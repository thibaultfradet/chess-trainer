import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ALGO_VERSION } from "../domain/classify.ts";
import type { PositionEval } from "../domain/types.ts";
import { createAnalysesRepo } from "../services/db/analysesRepo.ts";
import { createEvaluationsRepo } from "../services/db/evaluationsRepo.ts";
import { createGamesRepo } from "../services/db/gamesRepo.ts";
import { ChessTrainerDb, type GameRecord } from "../services/db/schema.ts";
import { createSettingsRepo } from "../services/db/settingsRepo.ts";
import type { SearchOptions } from "../services/engine/EngineClient.ts";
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
  private release: (() => void) | null = null;

  analyse(fen: string, options: SearchOptions): Promise<PositionEval> {
    this.searched.push({ fen, options });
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

beforeEach(async () => {
  dbCounter += 1;
  db = new ChessTrainerDb(`store-test-${dbCounter}`);
  engines = [];
  holdSearches = false;
  store = createAnalysisStore({
    games: createGamesRepo(db),
    settings: createSettingsRepo(db),
    evaluations: createEvaluationsRepo(db),
    analyses: createAnalysesRepo(db),
    isBook: () => false,
    createEngine: () => {
      const engine = new FakeEngine();
      engine.hold = holdSearches;
      engines.push(engine);
      return engine;
    },
  });
  await db.games.add(GAME);
});

afterEach(async () => {
  store.getState().release();
  await db.delete();
});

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
    expect(engines).toHaveLength(1);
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
    await promise;
    expect(store.getState().status).toBe("cancelled");
    expect(store.getState().analysis).toBeNull();
    expect(await db.analyses.count()).toBe(0);
    expect(await db.evaluations.count()).toBe(0);
  });

  it("reuses one engine across games and frees it on release", async () => {
    await db.games.add({ ...GAME, id: "pgn:other", white: "Carla" });
    await store.getState().load(GAME.id);
    await store.getState().start();
    await store.getState().load("pgn:other");
    await store.getState().start();
    expect(engines).toHaveLength(1);
    expect(store.getState().analysis?.gameId).toBe("pgn:other");

    store.getState().release();
    expect(engines[0]?.disposed).toBe(true);
    expect(store.getState().status).toBe("idle");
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
});
