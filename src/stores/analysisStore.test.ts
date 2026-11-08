import "fake-indexeddb/auto";
import { makeFen } from "chessops/fen";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ALGO_VERSION } from "../domain/classify.ts";
import { parsePosition, playUci } from "../domain/position.ts";
import { RETRY_UNDO_DELAY_MS } from "../domain/retry.ts";
import type { Classification, PositionEval, Score } from "../domain/types.ts";
import {
  ANALYSIS_ENGINE_COUNT,
  gamePositions,
} from "../services/analysis/analyzeGame.ts";
import { OllamaError } from "../services/coach/ollamaClient.ts";
import { createAnalysesRepo } from "../services/db/analysesRepo.ts";
import { createCoachTextsRepo } from "../services/db/coachTextsRepo.ts";
import {
  createEvaluationsRepo,
  evaluationKeyFen,
} from "../services/db/evaluationsRepo.ts";
import { createGamesRepo } from "../services/db/gamesRepo.ts";
import { ChessTrainerDb, type GameRecord } from "../services/db/schema.ts";
import { createSettingsRepo } from "../services/db/settingsRepo.ts";
import type { SearchOptions } from "../services/engine/EngineClient.ts";
import type { SoundId } from "../services/sound/moveSound.ts";
import {
  createAnalysisStore,
  type AnalysisStore,
  type OwnedEngine,
} from "./analysisStore.ts";

const GAME: GameRecord = {
  id: "pgn:game",
  platform: "pgn",
  white: "Alice",
  black: "Bruno",
  whiteElo: null,
  blackElo: null,
  result: "1-0",
  playedAt: null,
  timeControl: null,
  timeClass: null,
  userColor: null,
  pgn: "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0",
};

/** Fake engine client: instant searches unless `hold` is set. */
class FakeEngine implements OwnedEngine {
  readonly searched: { fen: string; options: SearchOptions }[] = [];
  disposed = false;
  hold = false;
  /** Rejects every search with this error. */
  failure: Error | null = null;
  private release: (() => void) | null = null;

  /** `analysis`: an engine of the analysis pool. */
  readonly kind: "single" | "analysis";

  constructor(kind: FakeEngine["kind"]) {
    this.kind = kind;
  }

  async init(): Promise<void> {}

  analyse(fen: string, options: SearchOptions): Promise<PositionEval> {
    this.searched.push({ fen, options });
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    const depth = "depth" in options ? options.depth : 0;
    const result: PositionEval = {
      fen,
      depth,
      lines: [{ multipv: 1, depth, score: { kind: "cp", value: 0 }, pv: [] }],
    };
    if (!this.hold) {
      return Promise.resolve(result);
    }
    return new Promise((resolve) => {
      this.release = () => resolve({ ...result, depth: 1 });
    });
  }

  async stop(): Promise<void> {
    this.release?.();
    this.release = null;
  }

  dispose(): void {
    this.disposed = true;
  }
}

let dbCounter = 0;
let db: ChessTrainerDb;
let engines: FakeEngine[];
let holdSearches: boolean;
let store: AnalysisStore;
let sounds: SoundId[];
/** Installed models answered to the coach; Ollama is offline by default. */
let installedModels: () => Promise<string[]>;
/** Answer of the coach, when online. */
let chatAnswer: string;

function createFakeEngine(kind: FakeEngine["kind"]): FakeEngine {
  const engine = new FakeEngine(kind);
  engine.hold = holdSearches;
  engines.push(engine);
  return engine;
}

beforeEach(async () => {
  dbCounter += 1;
  db = new ChessTrainerDb(`store-test-${dbCounter}`);
  engines = [];
  holdSearches = false;
  sounds = [];
  installedModels = () =>
    Promise.reject(new OllamaError("unavailable", "HTTP 500"));
  chatAnswer = "Ton coup g6 était meilleur.";
  store = createAnalysisStore({
    games: createGamesRepo(db),
    settings: createSettingsRepo(db),
    evaluations: createEvaluationsRepo(db),
    analyses: createAnalysesRepo(db),
    isBook: () => false,
    createEngine: () => createFakeEngine("single"),
    createAnalysisEngine: () => createFakeEngine("analysis"),
    coach: {
      listModels: () => installedModels(),
      streamChat: async function* () {
        yield chatAnswer;
      },
      savedModel: () => Promise.resolve(undefined),
      coachTexts: createCoachTextsRepo(db),
    },
    playSound: (sound) => sounds.push(sound),
  });
  await db.games.add(GAME);
});

afterEach(async () => {
  store.getState().release();
  await db.delete();
});

function fenAfter(fen: string, uci: string): string {
  const pos = parsePosition(fen);
  playUci(pos, uci);
  return makeFen(pos.toSetup());
}

/** Caches an evaluation of a position at depth 18. */
async function cacheEval(fen: string, score: Score, pv: string[] = []) {
  await createEvaluationsRepo(db).put({
    fen,
    depth: 18,
    lines: [{ multipv: 1, depth: 18, score, pv }],
  });
}

/** Loads and analyses the game, then goes to the position after `ply`. */
async function analyseAt(ply: number): Promise<void> {
  await store.getState().load(GAME.id);
  await store.getState().start();
  store.getState().goTo(ply);
}

/** FEN before 3… Nf6 (move index 5), the move retried by the tests. */
function fenBeforeNf6(): string {
  const game = store.getState().game!;
  return gamePositions(game.initialFen, game.moves)[5]!;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(condition: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
}

describe("analysisStore", () => {
  it("reports a game that does not exist", async () => {
    await store.getState().load("pgn:missing");
    expect(store.getState()).toMatchObject({
      gameId: "pgn:missing",
      status: "notFound",
      game: null,
    });
  });

  it("loads a game without analysis at the default depth", async () => {
    await store.getState().load(GAME.id);
    const state = store.getState();
    expect(state.status).toBe("ready");
    expect(state.depth).toBe(18);
    expect(state.analysis).toBeNull();
    expect(state.game?.moves).toEqual([
      "e2e4",
      "e7e5",
      "d1h5",
      "b8c6",
      "f1c4",
      "g8f6",
      "h5f7",
    ]);
    expect(engines).toHaveLength(0);
  });

  it("analyses the game at the depth of the settings", async () => {
    await db.settings.put({ key: "analysisDepth", value: 14 });
    await store.getState().load(GAME.id);
    const progress: (number | undefined)[] = [];
    const unsubscribe = store.subscribe((state) =>
      progress.push(state.progress?.done),
    );
    await store.getState().start();
    unsubscribe();

    const state = store.getState();
    expect(state.status).toBe("done");
    expect(state.analysis).toMatchObject({ gameId: GAME.id, depth: 14 });
    expect(state.progress).toBeNull();
    expect(progress).toContain(4);
    expect(engines[0]?.searched[0]?.options).toEqual({
      depth: 14,
      multiPv: 2,
    });
    expect(await db.analyses.get([GAME.id, 14, ALGO_VERSION])).toBeDefined();
  });

  it("shows a stored analysis without starting the engine", async () => {
    await store.getState().load(GAME.id);
    await store.getState().start();
    store.getState().release();

    await store.getState().load(GAME.id);
    expect(store.getState().status).toBe("done");
    expect(store.getState().analysis).not.toBeNull();
    await store.getState().start();
    expect(engines).toHaveLength(ANALYSIS_ENGINE_COUNT);
  });

  it("analyses with a pool of engines, then keeps one of them", async () => {
    await store.getState().load(GAME.id);
    await store.getState().start();
    expect(engines.map((e) => e.kind)).toEqual(
      Array(ANALYSIS_ENGINE_COUNT).fill("analysis"),
    );
    // Every engine of the pool has searched, one is kept.
    expect(engines.every((e) => e.searched.length > 0)).toBe(true);
    expect(engines.map((e) => e.disposed)).toEqual([false, true, true, true]);
  });

  it("cancels the running analysis", async () => {
    holdSearches = true;
    await store.getState().load(GAME.id);
    const promise = store.getState().start();
    await waitFor(() => engines[0]?.searched.length === 1);

    store.getState().cancel();
    expect(store.getState()).toMatchObject({
      status: "cancelled",
      progress: null,
    });
    // One engine is kept, the others are freed at once.
    expect(engines.map((e) => e.disposed)).toEqual([false, true, true, true]);
    await promise;
    expect(store.getState().status).toBe("cancelled");
    expect(store.getState().analysis).toBeNull();
    expect(await db.analyses.count()).toBe(0);
    expect(await db.evaluations.count()).toBe(0);
  });

  it("puts the kept engine back in the next pool, frees it on release", async () => {
    await db.games.add({ ...GAME, id: "pgn:other", white: "Carla" });
    await store.getState().load(GAME.id);
    await store.getState().start();
    await store.getState().load("pgn:other");
    await store.getState().start();
    // The second pool only needed three new engines.
    expect(engines).toHaveLength(2 * ANALYSIS_ENGINE_COUNT - 1);
    expect(engines.filter((e) => !e.disposed)).toEqual([engines[0]]);
    expect(store.getState().analysis?.gameId).toBe("pgn:other");

    store.getState().release();
    expect(engines.every((e) => e.disposed)).toBe(true);
    expect(store.getState().status).toBe("idle");
  });

  it("frees every engine after a failure of one of them", async () => {
    holdSearches = true;
    await store.getState().load(GAME.id);
    const promise = store.getState().start();
    await waitFor(() => engines.every((e) => e.searched.length === 1));
    engines.forEach((e) => (e.hold = false));
    engines[1]!.failure = new Error("wasm load failed");
    // The next search of the second engine fails.
    await engines[1]!.stop();
    await promise;
    expect(store.getState()).toMatchObject({
      status: "error",
      error: "wasm load failed",
      progress: null,
    });
    expect(engines.every((e) => e.disposed)).toBe(true);
  });

  it("restarts a cancelled analysis with the kept engine", async () => {
    holdSearches = true;
    await store.getState().load(GAME.id);
    const first = store.getState().start();
    await waitFor(() => engines.every((e) => e.searched.length === 1));
    store.getState().cancel();
    await first;

    holdSearches = false;
    engines[0]!.hold = false;
    await store.getState().start();
    expect(store.getState().status).toBe("done");
    expect(engines).toHaveLength(2 * ANALYSIS_ENGINE_COUNT - 1);
    expect(engines.filter((e) => !e.disposed)).toEqual([engines[0]]);
  });

  it("clamps the current move to the game", async () => {
    await store.getState().load(GAME.id);
    store.getState().goTo(3);
    expect(store.getState().ply).toBe(3);
    store.getState().goTo(-1);
    expect(store.getState().ply).toBe(0);
    store.getState().goTo(99);
    expect(store.getState().ply).toBe(7);
  });

  it("plays the sound of each step, forward and back", async () => {
    await analyseAt(0);
    store.getState().step(1);
    expect(store.getState().ply).toBe(1);
    store.getState().goTo(6);
    store.getState().step(1);
    expect(store.getState().ply).toBe(7);
    // The last move: nothing beyond it.
    store.getState().step(1);
    store.getState().step(-1);
    store.getState().step(-1);
    expect(store.getState().ply).toBe(5);
    // 1. e4, 4. Qxf7#, then back over 4. Qxf7# and 3… Nf6.
    expect(sounds).toEqual(["move", "check", "check", "move"]);
  });

  it("jumps without any sound", async () => {
    await analyseAt(7);
    store.getState().goTo(0);
    store.getState().step(-1);
    expect(store.getState().ply).toBe(0);
    expect(sounds).toEqual([]);
  });

  it("ends a preview and a retry on a step", async () => {
    await analyseAt(6);
    store.getState().previewBest();
    store.getState().step(-1);
    expect(store.getState()).toMatchObject({ ply: 5, preview: null });
    store.getState().startRetry();
    store.getState().step(1);
    expect(store.getState()).toMatchObject({ ply: 6, retry: null });
  });

  it("remembers the last game opened", async () => {
    await store.getState().load("pgn:missing");
    expect(await db.settings.get("lastOpenedGameId")).toBeUndefined();
    await store.getState().load(GAME.id);
    expect(await db.settings.get("lastOpenedGameId")).toEqual({
      key: "lastOpenedGameId",
      value: GAME.id,
    });
  });

  it("resets the tab and the orientation with each game", async () => {
    await store.getState().load(GAME.id);
    expect(store.getState()).toMatchObject({ tab: "report", flipped: false });
    store.getState().setTab("moves");
    store.getState().flip();
    expect(store.getState()).toMatchObject({ tab: "moves", flipped: true });
    store.getState().flip();
    expect(store.getState().flipped).toBe(false);
    store.getState().flip();
    await store.getState().load(GAME.id);
    expect(store.getState()).toMatchObject({ tab: "report", flipped: false });
  });

  it("ends a preview on navigation or back to the game", async () => {
    await analyseAt(3);
    store.getState().previewLine(2);
    expect(store.getState().preview).toEqual({ kind: "line", index: 2 });
    store.getState().backToGame();
    expect(store.getState().preview).toBeNull();
    store.getState().previewBest();
    expect(store.getState().preview).toEqual({ kind: "best" });
    store.getState().goTo(3);
    expect(store.getState()).toMatchObject({ ply: 3, preview: null });
  });

  it("has no preview on the initial position", async () => {
    await analyseAt(0);
    store.getState().previewBest();
    store.getState().previewLine(0);
    expect(store.getState().preview).toBeNull();
  });
});

describe("analysisStore retry mode", () => {
  it("needs an analysed move", async () => {
    await store.getState().load(GAME.id);
    store.getState().goTo(3);
    store.getState().startRetry();
    expect(store.getState().retry).toBeNull();

    await store.getState().start();
    store.getState().goTo(0);
    store.getState().startRetry();
    expect(store.getState().retry).toBeNull();
  });

  it("starts on the current move and ends the preview", async () => {
    await analyseAt(6);
    store.getState().previewBest();
    store.getState().startRetry();
    expect(store.getState()).toMatchObject({
      ply: 6,
      preview: null,
      retry: {
        moveIndex: 5,
        status: "waiting",
        attempt: null,
        solution: false,
      },
    });
  });

  it("accepts the engine's best move without searching", async () => {
    await analyseAt(6);
    await cacheEval(fenBeforeNf6(), { kind: "cp", value: 0 }, ["g7g6"]);
    const searches = engines[0]!.searched.length;
    store.getState().startRetry();
    await store.getState().playRetry("g7g6");
    expect(store.getState().retry).toMatchObject({
      status: "accepted",
      attempt: "g7g6",
    });
    expect(engines[0]!.searched).toHaveLength(searches);
    expect(sounds).toEqual(["move"]);
  });

  it("evaluates another move with the engine and caches it", async () => {
    await analyseAt(6);
    store.getState().startRetry();
    const fen = fenAfter(fenBeforeNf6(), "d7d6");
    await store.getState().playRetry("d7d6");
    // Every position is even for the fake engine: no loss.
    expect(store.getState().retry).toMatchObject({
      status: "accepted",
      attempt: "d7d6",
    });
    expect(engines[0]!.searched.at(-1)).toEqual({
      fen,
      options: { depth: 18, multiPv: 2 },
    });
    expect(await db.evaluations.get([evaluationKeyFen(fen), 18])).toBeDefined();
  });

  it("starts an engine for an analysis read from the database", async () => {
    await analyseAt(6);
    store.getState().release();
    await store.getState().load(GAME.id);
    store.getState().goTo(6);
    store.getState().startRetry();
    await store.getState().playRetry("d7d6");
    expect(engines).toHaveLength(ANALYSIS_ENGINE_COUNT + 1);
    expect(engines.at(-1)?.kind).toBe("single");
    expect(store.getState().retry?.status).toBe("accepted");
  });

  it("takes back a rejected move after a delay", async () => {
    await analyseAt(6);
    // After 3… g6, White is winning: Black loses far more than 2%.
    await cacheEval(fenAfter(fenBeforeNf6(), "g7g6"), {
      kind: "cp",
      value: 500,
    });
    store.getState().startRetry();
    await store.getState().playRetry("g7g6");
    expect(store.getState().retry).toMatchObject({
      status: "rejected",
      attempt: "g7g6",
    });
    expect(sounds).toEqual(["refused"]);
    // No new attempt while the move is on the board.
    await store.getState().playRetry("d7d6");
    expect(store.getState().retry?.attempt).toBe("g7g6");

    await sleep(RETRY_UNDO_DELAY_MS + 50);
    expect(store.getState().retry).toMatchObject({
      status: "rejected",
      attempt: null,
    });
  });

  it("drops a running evaluation on navigation", async () => {
    await analyseAt(6);
    engines[0]!.hold = true;
    store.getState().startRetry();
    const fen = fenAfter(fenBeforeNf6(), "d7d6");
    const promise = store.getState().playRetry("d7d6");
    await waitFor(() => engines[0]!.searched.at(-1)?.fen === fen);
    expect(store.getState().retry?.status).toBe("evaluating");

    store.getState().goTo(2);
    await promise;
    expect(store.getState()).toMatchObject({ ply: 2, retry: null });
    expect(sounds).toEqual([]);
    // The stopped search is not cached.
    expect(await db.evaluations.get([evaluationKeyFen(fen), 18])).toBe(
      undefined,
    );
  });

  it("shows the solution in the position before the move", async () => {
    await analyseAt(6);
    store.getState().startRetry();
    await store.getState().playRetry("d7d6");
    store.getState().showSolution();
    expect(store.getState().retry).toMatchObject({
      status: "waiting",
      attempt: null,
      solution: true,
    });
  });

  it("goes back to the retried move on quit", async () => {
    await analyseAt(6);
    store.getState().startRetry();
    store.getState().quitRetry();
    expect(store.getState()).toMatchObject({ ply: 6, retry: null });
  });
});

describe("analysisStore coach", () => {
  /** Classifies move `index` of the analysis as `classification`. */
  function classifyAs(index: number, classification: Classification) {
    const analysis = store.getState().analysis!;
    store.setState({
      analysis: {
        ...analysis,
        moves: analysis.moves.map((move) =>
          move.index === index ? { ...move, classification } : move,
        ),
      },
    });
  }

  /** 3… Nf6 is a blunder; the engine preferred 3… g6. */
  async function blunderAtNf6() {
    await analyseAt(6);
    classifyAs(5, "blunder");
    await cacheEval(fenBeforeNf6(), { kind: "cp", value: 0 }, ["g7g6"]);
  }

  it("explains a blunder with the template when Ollama is offline", async () => {
    await blunderAtNf6();
    store.getState().explain();
    expect(store.getState().coach).toMatchObject({
      ply: 6,
      status: "thinking",
    });
    await waitFor(() => store.getState().coach?.status === "done");
    expect(store.getState().coach).toMatchObject({
      ply: 6,
      notice: "offline",
      text: expect.stringMatching(/^Le meilleur coup était g6\./),
    });
  });

  it("streams the answer of the coach", async () => {
    installedModels = () => Promise.resolve(["qwen3:8b"]);
    await blunderAtNf6();
    store.getState().explain();
    await waitFor(() => store.getState().coach?.status === "done");
    expect(store.getState().coach).toEqual({
      ply: 6,
      status: "done",
      text: "Ton coup g6 était meilleur.",
      notice: null,
    });
    // The null move search runs at depth 10, MultiPV 1.
    expect(engines[0]!.searched.at(-1)?.options).toEqual({
      depth: 10,
      multiPv: 1,
    });
  });

  it("does not explain the other categories", async () => {
    await analyseAt(6);
    classifyAs(5, "good");
    store.getState().explain();
    expect(store.getState().coach).toBeNull();
  });

  it("abandons a running explanation and keeps a finished one", async () => {
    let answer: (models: string[]) => void = () => undefined;
    installedModels = () => new Promise((resolve) => (answer = resolve));
    await blunderAtNf6();
    store.getState().explain();
    store.getState().stopExplaining();
    answer(["qwen3:8b"]);
    await sleep(10);
    expect(store.getState().coach).toBeNull();

    installedModels = () => Promise.reject(new TypeError("offline"));
    store.getState().explain();
    await waitFor(() => store.getState().coach?.status === "done");
    store.getState().stopExplaining();
    expect(store.getState().coach?.status).toBe("done");
  });
});

describe("analysisStore summary", () => {
  it("summarizes the game with the template when Ollama is offline", async () => {
    await analyseAt(0);
    store.getState().summarize();
    expect(store.getState().summary?.status).toBe("thinking");
    await waitFor(() => store.getState().summary?.status === "done");
    expect(store.getState().summary).toMatchObject({
      notice: "offline",
      text: expect.stringMatching(/^Précision : Blancs /),
    });
    expect(await db.coachTexts.count()).toBe(0);
  });

  it("streams the summary of the coach and caches it", async () => {
    installedModels = () => Promise.resolve(["qwen3:8b"]);
    chatAnswer = "Belle partie, bravo !";
    await analyseAt(0);
    store.getState().summarize();
    await waitFor(() => store.getState().summary?.status === "done");
    expect(store.getState().summary).toEqual({
      status: "done",
      text: "Belle partie, bravo !",
      notice: null,
    });
    expect(await createCoachTextsRepo(db).get(GAME.id, -1, "qwen3:8b")).toBe(
      "Belle partie, bravo !",
    );
  });

  it("shows the cached summary of the current model", async () => {
    installedModels = () => Promise.resolve(["qwen3:8b"]);
    await analyseAt(0);
    store.getState().showCachedSummary();
    expect(store.getState().summary?.status).toBe("checking");
    await waitFor(() => store.getState().summary?.status !== "checking");
    expect(store.getState().summary).toBeNull();

    await createCoachTextsRepo(db).put({
      gameId: GAME.id,
      ply: -1,
      model: "qwen3:8b",
      text: "Déjà résumée.",
    });
    store.getState().showCachedSummary();
    await waitFor(() => store.getState().summary?.status === "done");
    expect(store.getState().summary?.text).toBe("Déjà résumée.");
  });

  it("abandons a running summary and keeps a finished one", async () => {
    let answer: (models: string[]) => void = () => undefined;
    installedModels = () => new Promise((resolve) => (answer = resolve));
    await analyseAt(0);
    store.getState().summarize();
    store.getState().stopSummarizing();
    answer(["qwen3:8b"]);
    await sleep(10);
    expect(store.getState().summary).toBeNull();

    installedModels = () => Promise.reject(new TypeError("offline"));
    store.getState().summarize();
    await waitFor(() => store.getState().summary?.status === "done");
    store.getState().stopSummarizing();
    expect(store.getState().summary?.status).toBe("done");

    // Another game, or the same one reopened, starts without a summary.
    await store.getState().load(GAME.id);
    expect(store.getState().summary).toBeNull();
  });
});
