import "fake-indexeddb/auto";
import { makeFen } from "chessops/fen";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassifiedMove } from "../../domain/classify.ts";
import { parsePosition, playUci } from "../../domain/position.ts";
import type {
  Classification,
  EngineLine,
  PositionEval,
  Score,
} from "../../domain/types.ts";
import { createCoachTextsRepo } from "../db/coachTextsRepo.ts";
import {
  createEvaluationsRepo,
  evaluationKeyFen,
} from "../db/evaluationsRepo.ts";
import { ChessTrainerDb } from "../db/schema.ts";
import {
  explainMove,
  findIgnoredThreat,
  plainAnswer,
  type CoachUpdate,
  type ExplainMoveDeps,
} from "./explainMove.ts";
import type { ChatRequest } from "./ollamaClient.ts";
import { OllamaError } from "./ollamaClient.ts";

const line = (score: Score, pv: string[]): EngineLine => ({
  multipv: 1,
  depth: 18,
  score,
  pv,
});

function fenAfter(fen: string, uci: string): string {
  const pos = parsePosition(fen);
  playUci(pos, uci);
  return makeFen(pos.toSetup());
}

function classified(
  fenBefore: string,
  uci: string,
  classification: Classification,
): ClassifiedMove {
  return {
    index: 0,
    color: parsePosition(fenBefore).turn,
    uci,
    fenBefore,
    fenAfter: fenAfter(fenBefore, uci),
    classification,
    winBefore: 85,
    winAfter: 20,
    loss: 65,
    accuracy: null,
  };
}

// Kd2?? allows ...Nb3+, forking the king and the rook a1.
const FORK_FEN = "4k3/8/8/8/3n4/8/8/R3K3 w - - 0 1";
const BLUNDER = classified(FORK_FEN, "e1d2", "blunder");
const FALLBACK =
  "Le meilleur coup était Ta4. Ton coup permet à l'adversaire une attaque " +
  "sur la tour a1, en prise. Le meilleur coup créait une attaque sur le " +
  "cavalier d4, en prise.";

let dbCounter = 0;
let db: ChessTrainerDb;
/** Lines of the fake engine, by position (without move counters). */
let engineLines: Map<string, EngineLine>;
let searched: string[];
let chatRequests: ChatRequest[];
let deps: ExplainMoveDeps;

const engineKey = (fen: string) =>
  evaluationKeyFen(fen).split(" ").slice(0, 4).join(" ");

function engineLine(fen: string, score: Score, pv: string[]) {
  engineLines.set(engineKey(fen), line(score, pv));
}

/** Streams the given chunks. */
async function* chunksOf(chunks: string[]): AsyncGenerator<string> {
  for (const chunk of chunks) {
    yield chunk;
  }
}

beforeEach(async () => {
  dbCounter += 1;
  db = new ChessTrainerDb(`coach-test-${dbCounter}`);
  engineLines = new Map();
  searched = [];
  chatRequests = [];
  const evaluations = createEvaluationsRepo(db);
  deps = {
    listModels: () => Promise.resolve(["qwen3:8b"]),
    streamChat: (request) => {
      chatRequests.push(request);
      return chunksOf(["Rd2 ", "permet Cb3+, ", "qui gagne la tour a1."]);
    },
    savedModel: () => Promise.resolve(undefined),
    coachTexts: createCoachTextsRepo(db),
    evaluations,
    analyse: (fen: string, depth: number): Promise<PositionEval> => {
      searched.push(fen);
      const found = engineLines.get(engineKey(fen));
      return Promise.resolve({
        fen,
        depth,
        lines: [{ ...(found ?? line({ kind: "cp", value: 0 }, [])), depth }],
      });
    },
  };
  // Analysis of the game at depth 18.
  await evaluations.put({
    fen: FORK_FEN,
    depth: 18,
    lines: [line({ kind: "cp", value: 450 }, ["a1a4", "d4c6", "a4a6"])],
  });
  await evaluations.put({
    fen: BLUNDER.fenAfter,
    depth: 18,
    lines: [line({ kind: "cp", value: -254 }, ["d4b3", "d2c3", "b3a1"])],
  });
  // The threat ...Nc2+ of P0 is parried by Kd2: Kxc2.
  engineLine("4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1", { kind: "cp", value: -300 }, [
    "d4c2",
    "e1d2",
    "c2a1",
  ]);
  engineLine(fenAfter(BLUNDER.fenAfter, "d4c2"), { kind: "cp", value: 300 }, [
    "d2c2",
  ]);
});

afterEach(async () => {
  await db.delete();
});

async function explain(
  move: ClassifiedMove = BLUNDER,
  signal: AbortSignal = new AbortController().signal,
): Promise<CoachUpdate[]> {
  const updates: CoachUpdate[] = [];
  await explainMove(
    {
      gameId: "pgn:game",
      ply: 1,
      move,
      depth: 18,
      signal,
      onUpdate: (update) => updates.push(update),
    },
    deps,
  );
  return updates;
}

describe("explainMove", () => {
  it("streams the answer of the coach and caches it", async () => {
    const updates = await explain();
    expect(updates).toEqual([
      { status: "thinking", text: "", notice: null },
      { status: "streaming", text: "Rd2", notice: null },
      { status: "streaming", text: "Rd2 permet Cb3+,", notice: null },
      {
        status: "streaming",
        text: "Rd2 permet Cb3+, qui gagne la tour a1.",
        notice: null,
      },
      {
        status: "done",
        text: "Rd2 permet Cb3+, qui gagne la tour a1.",
        notice: null,
      },
    ]);
    expect(chatRequests[0]?.model).toBe("qwen3:8b");
    expect(chatRequests[0]?.messages[1]?.content).toContain('"san": "Cb3+"');
    expect(await createCoachTextsRepo(db).get("pgn:game", 1, "qwen3:8b")).toBe(
      "Rd2 permet Cb3+, qui gagne la tour a1.",
    );
  });

  it("caches the threat searches at depth 10", async () => {
    await explain();
    expect(searched).toHaveLength(2);
    expect(
      await createEvaluationsRepo(db).findAtLeast(
        "4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1",
        10,
      ),
    ).toMatchObject({ depth: 10 });
  });

  it("shows a cached explanation without the engine or the coach", async () => {
    await createCoachTextsRepo(db).put({
      gameId: "pgn:game",
      ply: 1,
      model: "qwen3:8b",
      text: "Déjà expliqué.",
    });
    expect((await explain()).at(-1)).toEqual({
      status: "done",
      text: "Déjà expliqué.",
      notice: null,
    });
    expect(searched).toEqual([]);
    expect(chatRequests).toEqual([]);
  });

  it("uses the saved model while it is installed", async () => {
    deps.listModels = () => Promise.resolve(["gemma3:12b", "qwen3:8b"]);
    deps.savedModel = () => Promise.resolve("gemma3:12b");
    await explain();
    expect(chatRequests[0]?.model).toBe("gemma3:12b");
  });

  it("falls back when Ollama is offline", async () => {
    deps.listModels = () =>
      Promise.reject(new OllamaError("unavailable", "HTTP 500"));
    expect((await explain()).at(-1)).toEqual({
      status: "done",
      text: FALLBACK,
      notice: "offline",
    });
    expect(chatRequests).toEqual([]);
  });

  it("falls back when no model is installed", async () => {
    deps.listModels = () => Promise.resolve([]);
    expect((await explain()).at(-1)?.notice).toBe("offline");
  });

  it("falls back when Ollama fails while answering", async () => {
    deps.streamChat = () =>
      (async function* () {
        yield "Rd2 ";
        throw new OllamaError("request", "model not found");
      })();
    expect((await explain()).at(-1)).toEqual({
      status: "done",
      text: FALLBACK,
      notice: "offline",
    });
  });

  it("stops and falls back at the first invented move", async () => {
    let signal: AbortSignal | undefined;
    deps.streamChat = (request) => {
      signal = request.signal;
      return chunksOf(["Il fallait ", "jouer Tb1 ", "puis Ta4."]);
    };
    const updates = await explain();
    expect(updates.at(-1)).toEqual({
      status: "done",
      text: FALLBACK,
      notice: "simplified",
    });
    expect(updates.map((u) => u.text)).not.toContain("Il fallait jouer Tb1");
    expect(signal?.aborted).toBe(true);
    expect(await createCoachTextsRepo(db).get("pgn:game", 1, "qwen3:8b")).toBe(
      undefined,
    );
  });

  it("rejects an invented move at the very end", async () => {
    deps.streamChat = () => chunksOf(["Il fallait jouer ", "Tb1."]);
    expect((await explain()).at(-1)?.notice).toBe("simplified");
  });

  it("drops the Markdown emphasis of the answer", async () => {
    deps.streamChat = () => chunksOf(["**Rd2** ", "permet **Cb3+**."]);
    expect((await explain()).at(-1)).toEqual({
      status: "done",
      text: "Rd2 permet Cb3+.",
      notice: null,
    });
    expect(plainAnswer("  *Ta4* était **meilleur**. ")).toBe(
      "Ta4 était meilleur.",
    );
  });

  it("rejects an empty answer", async () => {
    deps.streamChat = () => chunksOf(["  "]);
    expect((await explain()).at(-1)?.notice).toBe("simplified");
  });

  it("falls back without the evaluation after the move", async () => {
    await db.evaluations.clear();
    await createEvaluationsRepo(db).put({
      fen: FORK_FEN,
      depth: 18,
      lines: [line({ kind: "cp", value: 450 }, ["a1a4", "d4c6", "a4a6"])],
    });
    expect((await explain()).at(-1)).toEqual({
      status: "done",
      text: "Le meilleur coup était Ta4. Le meilleur coup créait une attaque sur le cavalier d4, en prise.",
      notice: "simplified",
    });
    expect(chatRequests).toEqual([]);
  });

  it("praises a Brilliant move in the fallback", async () => {
    deps.listModels = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(
      (await explain(classified(FORK_FEN, "a1a4", "brilliant"))).at(-1)?.text,
    ).toBe("Un vrai sacrifice, qui tient : bravo !");
  });

  it("rejects with the abort reason once abandoned", async () => {
    const controller = new AbortController();
    deps.streamChat = (request) =>
      (async function* () {
        yield "Rd2 ";
        controller.abort();
        request.signal?.throwIfAborted();
        yield "permet Cb3+.";
      })();
    const onUpdate = vi.fn();
    await expect(
      explainMove(
        {
          gameId: "pgn:game",
          ply: 1,
          move: BLUNDER,
          depth: 18,
          signal: controller.signal,
          onUpdate,
        },
        deps,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });
});

describe("findIgnoredThreat", () => {
  // White to move: the knight e5 hangs to ...Qxe5+. h3?? ignores it.
  const fen = "4k3/8/3q4/4N3/8/8/7P/4K3 w - - 0 1";
  const nullFen = "4k3/8/3q4/4N3/8/8/7P/4K3 b - - 0 1";

  beforeEach(() => {
    engineLine(nullFen, { kind: "cp", value: -900 }, ["d6e5", "e1d1"]);
  });

  it("finds a threat the move leaves on", async () => {
    const move = classified(fen, "h2h3", "blunder");
    engineLine(fenAfter(move.fenAfter, "d6e5"), { kind: "cp", value: -1000 }, [
      "e1d1",
    ]);
    expect(
      await findIgnoredThreat(move, deps, new AbortController().signal),
    ).toEqual({
      fen: nullFen,
      pv: ["d6e5", "e1d1"],
      outcome: { gain: 3, mateIn: null },
    });
  });

  it("ignores a threat the move parries", async () => {
    // Nc4 saves the knight: ...Qd6-e5+ wins nothing.
    const move = classified(fen, "e5c4", "inaccuracy");
    engineLine(fenAfter(move.fenAfter, "d6e5"), { kind: "cp", value: -500 }, [
      "e1d1",
    ]);
    expect(
      await findIgnoredThreat(move, deps, new AbortController().signal),
    ).toBeNull();
  });

  it("does not pass in check", async () => {
    // Black to move is in check from the rook e1: no null move.
    const move = classified(
      "4k3/8/8/8/8/8/8/4R1K1 b - - 0 1",
      "e8d7",
      "mistake",
    );
    expect(
      await findIgnoredThreat(move, deps, new AbortController().signal),
    ).toBeNull();
    expect(searched).toEqual([]);
  });
});
