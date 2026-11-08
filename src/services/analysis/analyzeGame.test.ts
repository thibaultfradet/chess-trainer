import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ALGO_VERSION, classifyGame } from "../../domain/classify.ts";
import type { PositionEval } from "../../domain/types.ts";
import { createAnalysesRepo } from "../db/analysesRepo.ts";
import {
  createEvaluationsRepo,
  evaluationKeyFen,
} from "../db/evaluationsRepo.ts";
import { ChessTrainerDb } from "../db/schema.ts";
import type { SearchOptions } from "../engine/EngineClient.ts";
import { EnginePool, type PooledEngine } from "../engine/EnginePool.ts";
import {
  AnalysisCancelledError,
  analyzeGame,
  gamePositions,
  type AnalysisEngine,
  type AnalyzeGameDeps,
  type GameAnalysisProgress,
} from "./analyzeGame.ts";

const INITIAL_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
// Scholar's mate: the final position is checkmate.
const MOVES = ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6", "h5f7"];
const FENS = gamePositions(INITIAL_FEN, MOVES);
const GAME_ID = "pgn:scholar";

function evaluation(fen: string, depth: number, cp = 0): PositionEval {
  return {
    fen,
    depth,
    lines: [{ multipv: 1, depth, score: { kind: "cp", value: cp }, pv: [] }],
  };
}

interface PendingSearch {
  fen: string;
  options: SearchOptions;
  resolve(result: PositionEval): void;
}

/** Fake engine client: instant searches, or held ones driven by the test. */
class FakeEngine implements AnalysisEngine, PooledEngine {
  readonly searched: string[] = [];
  stopCalls = 0;
  /**
   * Searches with this 1-based rank wait for the test or for `stop()`;
   * every search when true.
   */
  hold: number | boolean = false;
  /** Rejects every search with this error. */
  failure: Error | null = null;
  pending: PendingSearch | null = null;

  async init(): Promise<void> {}

  dispose(): void {}

  analyse(fen: string, options: SearchOptions): Promise<PositionEval> {
    this.searched.push(fen);
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    const depth = "depth" in options ? options.depth : 0;
    if (this.hold !== true && this.searched.length !== this.hold) {
      return Promise.resolve(evaluation(fen, depth));
    }
    return new Promise((resolve) => {
      this.pending = {
        fen,
        options,
        resolve: (result) => {
          this.pending = null;
          resolve(result);
        },
      };
    });
  }

  async stop(): Promise<void> {
    this.stopCalls += 1;
    // A stopped search resolves with what it reached so far.
    this.pending?.resolve(evaluation(this.pending.fen, 5));
  }

  async waitForPending(): Promise<PendingSearch> {
    for (let i = 0; i < 100 && !this.pending; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (!this.pending) {
      throw new Error("No pending search");
    }
    return this.pending;
  }
}

async function waitFor(condition: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
}

let dbCounter = 0;
let db: ChessTrainerDb;
let engine: FakeEngine;
let deps: AnalyzeGameDeps;

beforeEach(() => {
  dbCounter += 1;
  db = new ChessTrainerDb(`analyze-test-${dbCounter}`);
  engine = new FakeEngine();
  deps = {
    engines: new EnginePool([engine]),
    evaluations: createEvaluationsRepo(db),
    analyses: createAnalysesRepo(db),
    isBook: () => false,
  };
});

afterEach(async () => {
  await db.delete();
});

const request = (depth = 18) => ({
  gameId: GAME_ID,
  initialFen: INITIAL_FEN,
  moves: MOVES,
  depth,
});

describe("gamePositions", () => {
  it("lists the n + 1 positions of the game", () => {
    expect(FENS).toHaveLength(MOVES.length + 1);
    expect(FENS[0]).toBe(INITIAL_FEN);
    expect(FENS[1]).toBe(
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    );
  });
});

describe("analyzeGame", () => {
  it("searches every position without cache, then stores everything", async () => {
    const progress: GameAnalysisProgress[] = [];
    const analysis = await analyzeGame(
      { ...request(), onProgress: (p) => progress.push(p) },
      deps,
    );

    // The final checkmate is resolved from the rules, not searched.
    expect(engine.searched).toEqual(FENS.slice(0, -1));
    expect(progress).toEqual(
      FENS.map((_, i) => ({ done: i, total: FENS.length })).concat({
        done: FENS.length,
        total: FENS.length,
      }),
    );
    expect(analysis).toMatchObject({
      gameId: GAME_ID,
      depth: 18,
      algoVersion: ALGO_VERSION,
    });
    expect(analysis.moves).toHaveLength(MOVES.length);
    expect(await db.evaluations.count()).toBe(FENS.length - 1);
    expect(await db.analyses.get([GAME_ID, 18, ALGO_VERSION])).toEqual(
      analysis,
    );
  });

  it("searches with MultiPV 2 at the requested depth", async () => {
    engine.hold = 1;
    const promise = analyzeGame(request(14), deps);
    const pending = await engine.waitForPending();
    expect(pending.options).toEqual({ depth: 14, multiPv: 2 });
    pending.resolve(evaluation(pending.fen, 14));
    engine.pending = null;
    await promise;
  });

  it("uses the cached evaluations and searches only the others", async () => {
    await deps.evaluations.put(evaluation(FENS[0]!, 18));
    await deps.evaluations.put(evaluation(FENS[3]!, 18));
    await analyzeGame(request(), deps);
    expect(engine.searched).toEqual(
      FENS.slice(0, -1).filter((_, i) => i !== 0 && i !== 3),
    );
  });

  it("accepts a deeper cached evaluation, not a shallower one", async () => {
    await deps.evaluations.put(evaluation(FENS[1]!, 22, 40));
    await deps.evaluations.put(evaluation(FENS[2]!, 14));
    const analysis = await analyzeGame(request(), deps);
    expect(engine.searched).not.toContain(FENS[1]);
    expect(engine.searched).toContain(FENS[2]);
    // The deeper evaluation is the one classified: e4 gains 40 cp.
    expect(analysis.moves[0]?.winAfter).toBeGreaterThan(50);
    expect(await db.evaluations.count()).toBe(FENS.length);
  });

  it("shares the cache between move numbers, not half-move clocks", async () => {
    const [board, turn, castling, ep] = FENS[2]!.split(" ");
    const position = [board, turn, castling, ep].join(" ");
    await deps.evaluations.put(evaluation(`${position} 0 7`, 18));
    await deps.evaluations.put(evaluation(`${position} 12 2`, 18));
    await analyzeGame(request(), deps);
    // FENS[2] is the same position at move 2 with a half-move clock of 0.
    expect(engine.searched).not.toContain(FENS[2]);
    expect(engine.searched).toHaveLength(FENS.length - 2);
  });

  it("returns an existing analysis without evaluating anything", async () => {
    const first = await analyzeGame(request(), deps);
    engine.searched.length = 0;
    await db.evaluations.clear();

    const progress: GameAnalysisProgress[] = [];
    const second = await analyzeGame(
      { ...request(), onProgress: (p) => progress.push(p) },
      deps,
    );
    expect(second).toEqual(first);
    expect(engine.searched).toEqual([]);
    expect(progress).toEqual([]);
  });

  it("reuses the evaluations of a deeper analysis at another depth", async () => {
    await analyzeGame(request(22), deps);
    engine.searched.length = 0;
    const analysis = await analyzeGame(request(18), deps);
    expect(engine.searched).toEqual([]);
    expect(analysis.depth).toBe(18);
    expect(await db.analyses.count()).toBe(2);
  });

  it("stops the engine on cancel and writes no analysis", async () => {
    engine.hold = 3;
    const controller = new AbortController();
    const promise = analyzeGame(
      { ...request(), signal: controller.signal },
      deps,
    );
    await engine.waitForPending();
    controller.abort();

    await expect(promise).rejects.toBeInstanceOf(AnalysisCancelledError);
    expect(engine.stopCalls).toBe(1);
    expect(engine.searched).toHaveLength(3);
    // The two completed searches stay cached, the stopped one is dropped.
    const cached = await db.evaluations.toArray();
    expect(cached.map((e) => e.fen).sort()).toEqual(
      [FENS[0]!, FENS[1]!].map(evaluationKeyFen).sort(),
    );
    expect(cached.every((e) => e.depth === 18)).toBe(true);
    expect(await db.analyses.count()).toBe(0);
  });

  it("spreads the positions over the engines, one search each", async () => {
    const engines = [new FakeEngine(), new FakeEngine(), new FakeEngine()];
    engines.forEach((e) => (e.hold = true));
    deps.engines = new EnginePool(engines);
    const progress: number[] = [];
    const promise = analyzeGame(
      { ...request(), onProgress: (p) => progress.push(p.done) },
      deps,
    );
    // Every position gets its own score; the last engine to start
    // finishes first, so the results come back out of order.
    const score = (fen: string) => FENS.indexOf(fen) * 10;
    const finished: string[] = [];
    let busyAtOnce = 0;
    while (finished.length < FENS.length - 1) {
      await waitFor(
        () =>
          engines.filter((e) => e.pending).length ===
          Math.min(3, FENS.length - 1 - finished.length),
      );
      const busy = engines.filter((e) => e.pending);
      busyAtOnce = Math.max(busyAtOnce, busy.length);
      const pending = busy.at(-1)!.pending!;
      finished.push(pending.fen);
      pending.resolve(evaluation(pending.fen, 18, score(pending.fen)));
    }
    const analysis = await promise;

    expect(busyAtOnce).toBe(3);
    expect(engines.every((e) => e.searched.length > 0)).toBe(true);
    expect(finished).not.toEqual(FENS.slice(0, -1));
    expect(progress).toEqual(FENS.map((_, i) => i).concat(FENS.length));
    // The evaluations are classified by position, whatever their order.
    const evals = FENS.map((fen, i) =>
      i < FENS.length - 1
        ? evaluation(fen, 18, score(fen))
        : { fen, depth: 18, lines: [] },
    );
    expect(analysis.moves).toEqual(
      classifyGame(
        { initialFen: INITIAL_FEN, moves: MOVES, evals },
        () => false,
      ).moves,
    );
  });

  it("fails with the error of an engine and stops the others", async () => {
    const [held, failing] = [new FakeEngine(), new FakeEngine()];
    held.hold = true;
    failing.failure = new Error("wasm load failed");
    deps.engines = new EnginePool([held, failing]);

    await expect(analyzeGame(request(), deps)).rejects.toThrow(
      "wasm load failed",
    );
    // The search of the other engine is stopped, then dropped.
    expect(held.stopCalls).toBe(1);
    expect(held.searched).toEqual([FENS[0]]);
    expect(await db.evaluations.count()).toBe(0);
    expect(await db.analyses.count()).toBe(0);
  });

  it("stops every engine on cancel and keeps only the complete searches", async () => {
    const engines = [new FakeEngine(), new FakeEngine(), new FakeEngine()];
    engines.forEach((e) => (e.hold = true));
    deps.engines = new EnginePool(engines);
    const controller = new AbortController();
    const promise = analyzeGame(
      { ...request(), signal: controller.signal },
      deps,
    );
    await waitFor(() => engines.every((e) => e.pending));
    const first = engines[0]!.pending!;
    first.resolve(evaluation(first.fen, 18));
    await waitFor(() => engines[0]!.searched.length === 2);
    controller.abort();

    await expect(promise).rejects.toBeInstanceOf(AnalysisCancelledError);
    expect(engines.map((e) => e.stopCalls)).toEqual([1, 1, 1]);
    // No search starts after the cancellation.
    expect(engines.map((e) => e.searched.length)).toEqual([2, 1, 1]);
    const cached = await db.evaluations.toArray();
    expect(cached.map((e) => e.fen)).toEqual([evaluationKeyFen(first.fen)]);
    expect(await db.analyses.count()).toBe(0);
  });

  it("rejects at once when cancelled before it starts", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      analyzeGame({ ...request(), signal: controller.signal }, deps),
    ).rejects.toBeInstanceOf(AnalysisCancelledError);
    expect(engine.searched).toEqual([]);
  });
});
