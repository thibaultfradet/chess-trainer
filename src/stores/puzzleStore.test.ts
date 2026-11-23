import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodePuzzle, type Puzzle } from "../domain/puzzles/dataset.ts";
import { INITIAL_PUZZLE_RATING } from "../domain/puzzles/rating.ts";
import type { PositionEval } from "../domain/types.ts";
import type {
  PuzzleAttemptRecord,
  SettingKey,
  SettingsMap,
} from "../services/db/schema.ts";
import type {
  ProgressListener,
  SearchOptions,
} from "../services/engine/EngineClient.ts";
import type { SoundId } from "../services/sound/moveSound.ts";
import {
  boardFen,
  boardLastMove,
  boardOrientation,
  createPuzzleStore,
  OPPONENT_DELAY_MS,
  SOLUTION_STEP_MS,
  WRONG_MOVE_DELAY_MS,
  type PuzzleEngine,
  type PuzzleStore,
} from "./puzzleStore.ts";

// Black plays f7f6, then White mates: Rb8# (solution) or Re8#.
const MATE_IN_ONE: Puzzle = {
  id: "mate1",
  fen: "7k/5ppp/8/8/8/8/5PPP/1R2R1K1 b - - 0 1",
  moves: ["f7f6", "b1b8"],
  rating: 1500,
  ratingDeviation: 75,
  themes: ["mate", "mateIn1", "backRankMate"],
  game: "game/aaaa#1",
};

// Lichess puzzle 00008: three moves to find for White.
const LONG: Puzzle = {
  id: "00008",
  fen: "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24",
  moves: ["f2g3", "e6e7", "b2b1", "b3c1", "b1c1", "h6c1"],
  rating: 1819,
  ratingDeviation: 77,
  themes: ["crushing", "hangingPiece", "long", "middlegame"],
  game: "game/787zsVup/black#48",
};

class FakeEngine implements PuzzleEngine {
  readonly searches: {
    fen: string;
    options: SearchOptions;
    onProgress?: ProgressListener;
  }[] = [];
  disposed = false;

  analyse(fen: string, options: SearchOptions, onProgress?: ProgressListener) {
    this.searches.push({ fen, options, onProgress });
    return new Promise<PositionEval>(() => {});
  }

  stop() {
    return Promise.resolve();
  }

  dispose() {
    this.disposed = true;
  }
}

let settings: Map<SettingKey, unknown>;
let attempts: PuzzleAttemptRecord[];
let sounds: SoundId[];
let engines: FakeEngine[];
let stored: Puzzle[];
let store: PuzzleStore;

function makeStore(puzzles: Puzzle[], fail = false) {
  const files: Record<string, unknown> = {
    "index.json": {
      version: "v1",
      count: puzzles.length,
      files: [{ name: "puzzles-1400.json", band: 1400, count: puzzles.length }],
    },
    "puzzles-1400.json": puzzles.map(encodePuzzle),
  };
  return createPuzzleStore({
    settings: {
      get: async <K extends SettingKey>(key: K) =>
        settings.get(key) as SettingsMap[K] | undefined,
      set: async (key, value) => {
        settings.set(key, value);
      },
    },
    puzzles: {
      count: async () => stored.length,
      clear: async () => {
        stored = [];
      },
      bulkPut: async (list) => {
        stored.push(...list);
      },
      get: async (id) => stored.find((puzzle) => puzzle.id === id),
      idsInRange: async (min, max) =>
        stored
          .filter((p) => p.rating >= min && p.rating <= max)
          .map((p) => p.id),
      inRange: async (min, max) =>
        stored.filter((p) => p.rating >= min && p.rating <= max),
      countWithTheme: async (theme) =>
        stored.filter((p) => p.themes.includes(theme)).length,
      withTheme: async (theme) =>
        stored.filter((p) => p.themes.includes(theme)),
    },
    attempts: {
      add: async (attempt) => {
        attempts.push(attempt as PuzzleAttemptRecord);
      },
      all: async () => [...attempts],
    },
    fetchJson: async (name) => {
      if (fail) {
        throw new Error("offline");
      }
      return files[name];
    },
    createEngine: () => {
      const engine = new FakeEngine();
      engines.push(engine);
      return engine;
    },
    now: () => 1_700_000_000_000,
    random: () => 0,
    playSound: (sound) => sounds.push(sound),
  });
}

/** Starts the store and waits for the opponent's first move. */
async function ready(puzzles: Puzzle[]) {
  store = makeStore(puzzles);
  await store.getState().init();
  await vi.advanceTimersByTimeAsync(OPPONENT_DELAY_MS);
}

beforeEach(() => {
  vi.useFakeTimers();
  settings = new Map();
  attempts = [];
  sounds = [];
  engines = [];
  stored = [];
});

afterEach(() => {
  store?.getState().release();
  vi.useRealTimers();
});

describe("init", () => {
  it("imports the puzzles, then plays the opponent's move after 500 ms", async () => {
    store = makeStore([MATE_IN_ONE]);
    await store.getState().init();
    let state = store.getState();
    expect(state.data).toBe("ready");
    expect(state.importDone).toBe(1);
    expect(settings.get("puzzleDataset")).toBe("v1");
    expect(state.puzzle?.id).toBe("mate1");
    expect(state.phase).toBe("opponent");
    expect(boardFen(state)).toBe(MATE_IN_ONE.fen);
    expect(boardOrientation(state)).toBe("white");

    await vi.advanceTimersByTimeAsync(OPPONENT_DELAY_MS);
    state = store.getState();
    expect(state.phase).toBe("solving");
    expect(state.ply).toBe(1);
    expect(boardLastMove(state)).toBe("f7f6");
    expect(sounds).toEqual(["move"]);
  });

  it("restores the saved rating, difficulty and theme", async () => {
    const rating = { rating: 1800, deviation: 70, volatility: 0.06 };
    settings.set("puzzleRating", rating);
    settings.set("puzzleDifficulty", "harder");
    settings.set("puzzleTheme", "long");
    await ready([MATE_IN_ONE, LONG]);
    const state = store.getState();
    expect(state.rating).toEqual(rating);
    expect(state.difficulty).toBe("harder");
    expect(state.theme).toBe("long");
    expect(state.puzzle?.id).toBe("00008");
  });

  it("shows an error when the files cannot be read", async () => {
    store = makeStore([MATE_IN_ONE], true);
    await store.getState().init();
    expect(store.getState().data).toBe("error");
  });
});

describe("solving", () => {
  it("rates and records a puzzle solved at the first try", async () => {
    await ready([MATE_IN_ONE]);
    store.getState().move("b1b8");
    const state = store.getState();
    expect(state.phase).toBe("done");
    expect(state.outcome).toBe("success");
    expect(state.rating.rating).toBeGreaterThan(INITIAL_PUZZLE_RATING.rating);
    expect(state.ratingUpdate?.before).toEqual(INITIAL_PUZZLE_RATING);
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({
      puzzleId: "mate1",
      success: true,
      failure: null,
    });
    expect(settings.get("puzzleRating")).toEqual(state.rating);
    expect(state.attempts).toHaveLength(1);
  });

  it("accepts another checkmate", async () => {
    await ready([MATE_IN_ONE]);
    store.getState().move("e1e8");
    const state = store.getState();
    expect(state.outcome).toBe("success");
    expect(boardLastMove(state)).toBe("e1e8");
  });

  it("counts a wrong move as a failure, then takes it back after 600 ms", async () => {
    await ready([MATE_IN_ONE]);
    store.getState().move("b1b7");
    let state = store.getState();
    expect(state.phase).toBe("wrong");
    expect(boardLastMove(state)).toBe("b1b7");
    expect(state.outcome).toBe("failure");
    expect(state.rating.rating).toBeLessThan(INITIAL_PUZZLE_RATING.rating);
    expect(sounds.at(-1)).toBe("refused");
    expect(attempts[0]).toMatchObject({ success: false, failure: "mistake" });

    await vi.advanceTimersByTimeAsync(WRONG_MOVE_DELAY_MS);
    state = store.getState();
    expect(state.phase).toBe("solving");
    expect(boardFen(state)).toBe(state.line[1]);

    // Found afterwards: still a failure, recorded once.
    store.getState().move("b1b8");
    expect(store.getState().phase).toBe("done");
    expect(store.getState().outcome).toBe("failure");
    expect(attempts).toHaveLength(1);
  });

  it("plays the opponent's answers 500 ms after each good move", async () => {
    await ready([LONG]);
    store.getState().move("e6e7");
    expect(store.getState().phase).toBe("opponent");
    await vi.advanceTimersByTimeAsync(OPPONENT_DELAY_MS);
    expect(store.getState()).toMatchObject({ phase: "solving", ply: 3 });
    store.getState().move("b3c1");
    await vi.advanceTimersByTimeAsync(OPPONENT_DELAY_MS);
    store.getState().move("h6c1");
    expect(store.getState()).toMatchObject({
      phase: "done",
      outcome: "success",
      ply: 6,
    });
  });

  it("counts a hint as a failure and shows the piece, then the move", async () => {
    await ready([MATE_IN_ONE]);
    store.getState().hint();
    expect(store.getState()).toMatchObject({ hintStep: 1, outcome: "failure" });
    expect(attempts[0]).toMatchObject({ failure: "hint" });
    store.getState().hint();
    expect(store.getState().hintStep).toBe(2);
    expect(attempts).toHaveLength(1);
  });

  it("plays the rest of the solution one move every 500 ms", async () => {
    await ready([LONG]);
    store.getState().showSolution();
    expect(store.getState()).toMatchObject({
      phase: "showing",
      outcome: "failure",
    });
    expect(attempts[0]).toMatchObject({ failure: "solution" });
    await vi.advanceTimersByTimeAsync(SOLUTION_STEP_MS * 5);
    expect(store.getState()).toMatchObject({ phase: "done", ply: 6 });
  });

  it("ignores « Voir la solution » before the opponent's first move", async () => {
    store = makeStore([MATE_IN_ONE]);
    await store.getState().init();
    store.getState().showSolution();
    expect(store.getState()).toMatchObject({
      phase: "opponent",
      outcome: null,
    });
  });
});

describe("next, filters and replay", () => {
  it("never proposes an attempted puzzle again", async () => {
    await ready([MATE_IN_ONE]);
    store.getState().move("b1b8");
    store.getState().next();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getState().phase).toBe("empty");
  });

  it("loads a new puzzle when the difficulty or the theme changes", async () => {
    await ready([MATE_IN_ONE, LONG]);
    expect(store.getState().puzzle?.id).toBe("mate1");
    store.getState().setTheme("hangingPiece");
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getState().puzzle?.id).toBe("00008");
    expect(settings.get("puzzleTheme")).toBe("hangingPiece");
    store.getState().setDifficulty("hardest");
    expect(settings.get("puzzleDifficulty")).toBe("hardest");
    // An abandoned puzzle without any move is not recorded.
    expect(attempts).toHaveLength(0);
  });

  it("replays a puzzle without rating nor recording it", async () => {
    await ready([MATE_IN_ONE]);
    store.getState().move("b1b8");
    const rating = store.getState().rating;
    store.getState().replayPuzzle("mate1");
    await vi.advanceTimersByTimeAsync(OPPONENT_DELAY_MS);
    expect(store.getState()).toMatchObject({ replay: true, phase: "solving" });
    store.getState().move("b1b7");
    expect(store.getState().outcome).toBe("failure");
    expect(store.getState().rating).toEqual(rating);
    expect(attempts).toHaveLength(1);
  });
});

describe("analysis", () => {
  it("analyses from the position given to the user", async () => {
    await ready([MATE_IN_ONE]);
    store.getState().startAnalysis();
    expect(store.getState().analysis).toBeNull();

    store.getState().move("b1b8");
    store.getState().startAnalysis();
    await vi.advanceTimersByTimeAsync(0);
    const engine = engines[0];
    const start = store.getState().line[1];
    expect(engine?.searches[0]?.fen).toBe(start);
    expect(engine?.searches[0]?.options).toMatchObject({
      depth: 18,
      multiPv: 1,
    });

    engine?.searches[0]?.onProgress?.({
      eval: {
        fen: start ?? "",
        depth: 12,
        lines: [
          {
            multipv: 1,
            depth: 12,
            score: { kind: "mate", value: 1 },
            pv: ["b1b8"],
          },
        ],
      },
    });
    expect(store.getState().analysis?.evaluation).toMatchObject({
      bestMove: "b1b8",
      score: { kind: "mate", value: 1 },
    });

    store.getState().move("e1e7");
    expect(store.getState().analysis?.moves).toEqual(["e1e7"]);
    expect(boardLastMove(store.getState())).toBe("e1e7");
    store.getState().undoAnalysisMove();
    expect(boardFen(store.getState())).toBe(start);

    store.getState().stopAnalysis();
    expect(store.getState().analysis).toBeNull();
    expect(engine?.disposed).toBe(true);
    expect(boardFen(store.getState())).toBe(store.getState().line[2]);
  });
});
