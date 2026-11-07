import "fake-indexeddb/auto";
import { makeFen } from "chessops/fen";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ClassifiedMove,
  GameClassification,
  PlayerSummary,
} from "../../domain/classify.ts";
import { parsePosition, playUci } from "../../domain/position.ts";
import {
  CLASSIFICATIONS,
  type Classification,
  type EngineLine,
  type PositionEval,
  type Score,
} from "../../domain/types.ts";
import { createCoachTextsRepo } from "../db/coachTextsRepo.ts";
import { createEvaluationsRepo } from "../db/evaluationsRepo.ts";
import { ChessTrainerDb } from "../db/schema.ts";
import type { CoachUpdate, ExplainMoveDeps } from "./explainMove.ts";
import type { ChatRequest } from "./ollamaClient.ts";
import { OllamaError } from "./ollamaClient.ts";
import {
  cachedSummary,
  summarizeGame,
  SUMMARY_PLY,
  type SummarizeGameRequest,
} from "./summarizeGame.ts";

const line = (score: Score, pv: string[]): EngineLine => ({
  multipv: 1,
  depth: 18,
  score,
  pv,
});

// Kd2?? allows ...Nb3+, forking the king and the rook a1.
const FORK_FEN = "4k3/8/8/8/3n4/8/8/R3K3 w - - 0 1";
const AFTER_BLUNDER = (() => {
  const pos = parsePosition(FORK_FEN);
  playUci(pos, "e1d2");
  return makeFen(pos.toSetup());
})();
const BLUNDER: ClassifiedMove = {
  index: 0,
  color: "white",
  uci: "e1d2",
  fenBefore: FORK_FEN,
  fenAfter: AFTER_BLUNDER,
  classification: "blunder",
  winBefore: 85,
  winAfter: 20,
  loss: 65,
  accuracy: 4,
};

function summary(
  accuracy: number | null,
  counts: Partial<Record<Classification, number>>,
): PlayerSummary {
  const zeros = Object.fromEntries(CLASSIFICATIONS.map((c) => [c, 0]));
  return {
    accuracy,
    counts: { ...(zeros as Record<Classification, number>), ...counts },
  };
}

const ANALYSIS: GameClassification = {
  algoVersion: 1,
  moves: [BLUNDER],
  players: {
    white: summary(40.2, { blunder: 1 }),
    black: summary(null, {}),
  },
};

const FALLBACK =
  "Ta précision : 40,2. Tu as fait 1 gaffe. Le moment clé : 1. Rd2 " +
  "(Gaffe, meilleur coup Ta4).";
const ANSWER = "Tu as perdu la partie sur Rd2 : il fallait jouer Ta4.";

let dbCounter = 0;
let db: ChessTrainerDb;
let searched: string[];
let chatRequests: ChatRequest[];
let deps: ExplainMoveDeps;

async function* chunksOf(chunks: string[]): AsyncGenerator<string> {
  for (const chunk of chunks) {
    yield chunk;
  }
}

beforeEach(async () => {
  dbCounter += 1;
  db = new ChessTrainerDb(`summary-test-${dbCounter}`);
  searched = [];
  chatRequests = [];
  const evaluations = createEvaluationsRepo(db);
  deps = {
    listModels: () => Promise.resolve(["qwen3:8b"]),
    streamChat: (request) => {
      chatRequests.push(request);
      return chunksOf([
        "Tu as perdu ",
        "la partie sur Rd2 : ",
        "il fallait jouer Ta4.",
      ]);
    },
    savedModel: () => Promise.resolve(undefined),
    coachTexts: createCoachTextsRepo(db),
    evaluations,
    // No threat: the engine finds nothing in the null move positions.
    analyse: (fen: string, depth: number): Promise<PositionEval> => {
      searched.push(fen);
      return Promise.resolve({
        fen,
        depth,
        lines: [{ ...line({ kind: "cp", value: 0 }, []), depth }],
      });
    },
  };
  await evaluations.put({
    fen: FORK_FEN,
    depth: 18,
    lines: [line({ kind: "cp", value: 450 }, ["a1a4", "d4c6", "a4a6"])],
  });
  await evaluations.put({
    fen: AFTER_BLUNDER,
    depth: 18,
    lines: [line({ kind: "cp", value: -254 }, ["d4b3", "d2c3", "b3a1"])],
  });
});

afterEach(async () => {
  await db.delete();
});

async function summarize(
  changes: Partial<SummarizeGameRequest> = {},
): Promise<CoachUpdate[]> {
  const updates: CoachUpdate[] = [];
  await summarizeGame(
    {
      gameId: "pgn:game",
      analysis: ANALYSIS,
      userColor: "white",
      result: "0-1",
      depth: 18,
      signal: new AbortController().signal,
      onUpdate: (update) => updates.push(update),
      ...changes,
    },
    deps,
  );
  return updates;
}

describe("summarizeGame", () => {
  it("streams the summary of the coach and caches it", async () => {
    const updates = await summarize();
    expect(updates[0]).toEqual({ status: "thinking", text: "", notice: null });
    expect(updates[1]).toEqual({
      status: "streaming",
      text: "Tu as perdu",
      notice: null,
    });
    expect(updates.at(-1)).toEqual({
      status: "done",
      text: ANSWER,
      notice: null,
    });
    expect(
      await createCoachTextsRepo(db).get("pgn:game", SUMMARY_PLY, "qwen3:8b"),
    ).toBe(ANSWER);
  });

  it("sends the game facts with the key moments", async () => {
    await summarize();
    const user = chatRequests[0]?.messages[1]?.content ?? "";
    expect(user).toMatch(/^Faits de la partie \(JSON\) :/);
    const facts = JSON.parse(
      user.slice(user.indexOf("{"), user.lastIndexOf("}") + 1),
    );
    expect(facts).toMatchObject({
      userSide: "blancs",
      result: "victoire des noirs",
      accuracy: { blancs: 40.2 },
      counts: { blancs: { Gaffe: 1 }, noirs: {} },
      keyMoments: [
        {
          number: "1.",
          side: "blancs",
          played: { san: "Rd2", classification: "Gaffe" },
          best: "Ta4",
          winBefore: 85,
          winAfter: 20,
          winLoss: 65,
        },
      ],
    });
    expect(
      facts.keyMoments[0].allowed.map((m: { type: string }) => m.type),
    ).toContain("fourchette");
    // The threat search of the key moment.
    expect(searched).toEqual(["4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1"]);
  });

  it("has no key moment and no search when the user made no error", async () => {
    await summarize({ userColor: "black" });
    expect(searched).toEqual([]);
    expect(chatRequests[0]?.messages[1]?.content).toContain('"keyMoments": []');
  });

  it("shows a cached summary without the engine or the coach", async () => {
    await createCoachTextsRepo(db).put({
      gameId: "pgn:game",
      ply: SUMMARY_PLY,
      model: "qwen3:8b",
      text: "Déjà résumée.",
    });
    expect((await summarize()).at(-1)).toEqual({
      status: "done",
      text: "Déjà résumée.",
      notice: null,
    });
    expect(searched).toEqual([]);
    expect(chatRequests).toEqual([]);
  });

  it("falls back when Ollama is offline, without caching", async () => {
    deps.listModels = () =>
      Promise.reject(new OllamaError("unavailable", "HTTP 500"));
    expect((await summarize()).at(-1)).toEqual({
      status: "done",
      text: FALLBACK,
      notice: "offline",
    });
    expect(chatRequests).toEqual([]);
  });

  it("falls back when Ollama fails while answering", async () => {
    deps.streamChat = () =>
      (async function* () {
        yield "Tu as ";
        throw new OllamaError("request", "model not found");
      })();
    expect((await summarize()).at(-1)?.notice).toBe("offline");
  });

  it("stops and falls back at the first move absent from the facts", async () => {
    let signal: AbortSignal | undefined;
    deps.streamChat = (request) => {
      signal = request.signal;
      // Nb3+ is in the line of the move card, not in the game facts.
      return chunksOf(["Rd2 permettait ", "Cb3+ ", "et la partie a basculé."]);
    };
    const updates = await summarize();
    expect(updates.at(-1)).toEqual({
      status: "done",
      text: FALLBACK,
      notice: "simplified",
    });
    expect(signal?.aborted).toBe(true);
    expect(
      await createCoachTextsRepo(db).get("pgn:game", SUMMARY_PLY, "qwen3:8b"),
    ).toBeUndefined();
  });

  it("rejects with the abort reason once abandoned", async () => {
    const controller = new AbortController();
    deps.streamChat = (request) =>
      (async function* () {
        yield "Tu as ";
        controller.abort();
        request.signal?.throwIfAborted();
        yield "perdu.";
      })();
    const onUpdate = vi.fn();
    await expect(
      summarize({ signal: controller.signal, onUpdate }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });
});

describe("cachedSummary", () => {
  const signal = new AbortController().signal;

  it("reads the summary cached for the current model", async () => {
    expect(await cachedSummary("pgn:game", deps, signal)).toBeNull();
    await createCoachTextsRepo(db).put({
      gameId: "pgn:game",
      ply: SUMMARY_PLY,
      model: "qwen3:8b",
      text: "Déjà résumée.",
    });
    expect(await cachedSummary("pgn:game", deps, signal)).toBe("Déjà résumée.");
  });

  it("is null when Ollama is offline", async () => {
    await createCoachTextsRepo(db).put({
      gameId: "pgn:game",
      ply: SUMMARY_PLY,
      model: "qwen3:8b",
      text: "Déjà résumée.",
    });
    deps.listModels = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(await cachedSummary("pgn:game", deps, signal)).toBeNull();
  });
});
