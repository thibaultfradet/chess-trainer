import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { remainingTime } from "../domain/play/clock.ts";
import { BOT_ENGINE_OPTIONS } from "../domain/play/tiers.ts";
import type { PositionEval } from "../domain/types.ts";
import type {
  GameRecord,
  PlaySetup,
  SettingKey,
  SettingsMap,
} from "../services/db/schema.ts";
import {
  EngineCancelledError,
  type ProgressListener,
  type SearchOptions,
} from "../services/engine/EngineClient.ts";
import type { SoundId } from "../services/sound/moveSound.ts";
import {
  canHint,
  canUndo,
  createPlayStore,
  HINT_DEPTH,
  type PlayEngine,
  type PlayStore,
} from "./playStore.ts";

interface Search {
  kind: "bestMove" | "analyse";
  fen: string;
  options: SearchOptions;
  onProgress?: ProgressListener;
  resolve(value: never): void;
  reject(error: Error): void;
  settled: boolean;
}

class FakeEngine implements PlayEngine {
  readonly options: Record<string, unknown>[] = [];
  readonly searches: Search[] = [];
  stops = 0;
  disposed = false;

  setOptions(options: Record<string, string | number | boolean>) {
    this.options.push(options);
    return Promise.resolve();
  }

  analyse(fen: string, options: SearchOptions, onProgress?: ProgressListener) {
    return this.search<PositionEval>("analyse", fen, options, onProgress);
  }

  bestMove(fen: string, options: SearchOptions) {
    return this.search<string>("bestMove", fen, options);
  }

  stop() {
    this.stops++;
    return Promise.resolve();
  }

  dispose() {
    this.disposed = true;
  }

  /** Last search, still running. */
  get pending(): Search | undefined {
    return this.searches.filter((search) => !search.settled).at(-1);
  }

  private search<T>(
    kind: Search["kind"],
    fen: string,
    options: SearchOptions,
    onProgress?: ProgressListener,
  ): Promise<T> {
    if (options.preempt) {
      for (const search of this.searches) {
        if (!search.settled) {
          search.reject(new EngineCancelledError());
        }
      }
    }
    return new Promise<T>((resolve, reject) => {
      const search: Search = {
        kind,
        fen,
        options,
        onProgress,
        settled: false,
        resolve: (value) => {
          search.settled = true;
          resolve(value);
        },
        reject: (error) => {
          search.settled = true;
          reject(error);
        },
      };
      this.searches.push(search);
    });
  }
}

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function evalOf(fen: string, pv: string[], cp = 30): PositionEval {
  return {
    fen,
    depth: HINT_DEPTH,
    lines: [
      { multipv: 1, depth: HINT_DEPTH, score: { kind: "cp", value: cp }, pv },
    ],
  };
}

interface Harness {
  store: PlayStore;
  bot: FakeEngine;
  full: FakeEngine;
  saved: GameRecord[];
  settings: Map<SettingKey, unknown>;
  engines: FakeEngine[];
  sounds: SoundId[];
}

function setup(options: { random?: number; failSave?: boolean } = {}): Harness {
  const engines: FakeEngine[] = [];
  const saved: GameRecord[] = [];
  const settings = new Map<SettingKey, unknown>();
  const sounds: SoundId[] = [];
  const store = createPlayStore({
    settings: {
      get: async <K extends SettingKey>(key: K) =>
        settings.get(key) as SettingsMap[K] | undefined,
      set: async (key, value) => {
        settings.set(key, value);
      },
    },
    games: {
      add: async (game) => {
        if (options.failSave) {
          throw new Error("disk full");
        }
        saved.push(game);
        return true;
      },
    },
    loadUsernames: async () => ({ chesscom: "", lichess: "lia" }),
    createEngine: () => {
      const engine = new FakeEngine();
      engines.push(engine);
      return engine;
    },
    now: () => Date.now(),
    wallClock: () => Date.now(),
    random: () => options.random ?? 0.5,
    uuid: () => "uuid-1",
    playSound: (sound) => sounds.push(sound),
  });
  const harness = { store, saved, settings, engines, sounds } as Omit<
    Harness,
    "bot" | "full"
  >;
  return Object.defineProperties(harness, {
    bot: { get: () => engines[0] },
    full: { get: () => engines[1] },
  }) as Harness;
}

async function startGame(h: Harness, changes: Partial<PlaySetup> = {}) {
  await h.store.getState().init();
  h.store.getState().setSetup(changes);
  h.store.getState().start();
}

/**
 * Resolves the bot search with `uci`, as the single candidate of a tier with
 * human-like errors or the best move of Maximum, and waits for the simulated
 * delay.
 */
async function botPlays(h: Harness, uci: string) {
  const search = h.bot.pending;
  expect(search).toBeDefined();
  search?.resolve(
    (search.kind === "analyse" ? evalOf(search.fen, [uci]) : uci) as never,
  );
  await vi.advanceTimersByTimeAsync(800);
}

const state = (h: Harness) => h.store.getState();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 9, 24, 15, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("setup", () => {
  it("loads the defaults and the user's name", async () => {
    const h = setup();
    expect(state(h).status).toBe("loading");
    await state(h).init();
    expect(state(h).status).toBe("setup");
    expect(state(h).setup).toEqual({
      tier: "elo1000",
      color: "white",
      timeControl: "none",
    });
    expect(state(h).userName).toBe("lia");
  });

  it("remembers the last choices", async () => {
    const h = setup();
    await state(h).init();
    state(h).setSetup({ tier: "elo2000", timeControl: "5+0" });
    await vi.runAllTimersAsync();
    const saved = {
      tier: "elo2000",
      color: "white",
      timeControl: "5+0",
    };
    expect(h.settings.get("playSetup")).toEqual(saved);

    const next = setup();
    next.settings.set("playSetup", { ...saved, color: "black" });
    await state(next).init();
    expect(state(next).setup).toEqual({ ...saved, color: "black" });
  });

  it("falls back on the 1000 tier for a tier of an older version", async () => {
    const h = setup();
    h.settings.set("playSetup", {
      tier: "club",
      color: "black",
      timeControl: "5+0",
    } as unknown as PlaySetup);
    await state(h).init();
    expect(state(h).setup).toEqual({
      tier: "elo1000",
      color: "black",
      timeControl: "5+0",
    });
  });
});

describe("game", () => {
  it("sets the tier on the bot and evaluates at full strength", async () => {
    const h = setup();
    await startGame(h, { tier: "elo400" });
    expect(state(h).status).toBe("playing");
    expect(state(h).game?.userColor).toBe("white");
    expect(h.engines).toHaveLength(2);
    expect(h.bot.options).toEqual([BOT_ENGINE_OPTIONS]);
    expect(h.full.pending).toMatchObject({
      kind: "analyse",
      fen: START_FEN,
      options: { depth: 16, preempt: true },
    });
    expect(h.bot.pending).toBeUndefined();
    expect(state(h).evalVisible).toBe(false);
  });

  it("answers after the simulated delay, with the candidates of its tier", async () => {
    const h = setup({ random: 0.5 });
    await startGame(h);
    state(h).move("e2e4");
    expect(state(h).botThinking).toBe(true);
    // ≈ 1000: every legal move, depth 8.
    expect(h.bot.pending).toMatchObject({
      kind: "analyse",
      options: { depth: 8, multiPv: 20, preempt: true },
    });
    const fen = h.bot.pending!.fen;
    h.bot.pending?.resolve({
      fen,
      depth: 8,
      lines: [
        {
          multipv: 1,
          depth: 8,
          score: { kind: "cp", value: 30 },
          pv: ["e7e5"],
        },
        {
          multipv: 2,
          depth: 8,
          score: { kind: "cp", value: 900 },
          pv: ["f7f6"],
        },
      ],
    } as never);
    await vi.advanceTimersByTimeAsync(549);
    expect(state(h).moves).toEqual(["e2e4"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(state(h).moves).toEqual(["e2e4", "e7e5"]);
    expect(state(h).botThinking).toBe(false);
  });

  it("adds no delay when the search took longer", async () => {
    const h = setup({ random: 0 });
    await startGame(h, { tier: "maximum" });
    state(h).move("e2e4");
    expect(h.bot.pending?.options).toEqual({ movetime: 2000, preempt: true });
    await vi.advanceTimersByTimeAsync(2000);
    h.bot.pending?.resolve("e7e5" as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(state(h).moves).toEqual(["e2e4", "e7e5"]);
  });

  it("lets the bot open when the user plays Black", async () => {
    const h = setup();
    await startGame(h, { color: "black", tier: "elo1400" });
    // ≈ 1400 and above: 8 lines, depth 12.
    expect(h.bot.pending).toMatchObject({
      kind: "analyse",
      fen: START_FEN,
      options: { depth: 12, multiPv: 8, preempt: true },
    });
    state(h).move("e7e5");
    expect(state(h).moves).toEqual([]);
    await botPlays(h, "e2e4");
    state(h).move("e7e5");
    expect(state(h).moves).toEqual(["e2e4", "e7e5"]);
  });

  it("draws the color at random", async () => {
    const white = setup({ random: 0.2 });
    await startGame(white, { color: "random" });
    expect(state(white).game?.userColor).toBe("white");
    const black = setup({ random: 0.7 });
    await startGame(black, { color: "random" });
    expect(state(black).game?.userColor).toBe("black");
  });

  it("shows the evaluation of every position as the search goes", async () => {
    const h = setup();
    await startGame(h);
    const search = h.full.pending;
    search?.onProgress?.({ eval: evalOf(START_FEN, ["e2e4"], 20) });
    expect(state(h).evaluation).toEqual({
      fen: START_FEN,
      score: { kind: "cp", value: 20 },
    });
    state(h).move("e2e4");
    // The bot is thinking: the position after the user's move is evaluated.
    expect(search?.settled).toBe(true);
    expect(h.full.pending?.fen).toContain(" b KQkq");
  });
});

describe("hints", () => {
  it("shows the square, then the move, counted once", async () => {
    const h = setup();
    await startGame(h);
    expect(canHint(state(h))).toBe(true);
    state(h).hint();
    expect(state(h)).toMatchObject({ hintStep: 1, hintsUsed: 1 });
    // Shown once the search is done (decision B13).
    expect(state(h).bestMove).toBeNull();
    h.full.pending?.resolve(evalOf(START_FEN, ["d2d4", "d7d5"]) as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(state(h).bestMove).toEqual({ fen: START_FEN, uci: "d2d4" });
    state(h).hint();
    expect(state(h)).toMatchObject({ hintStep: 2, hintsUsed: 1 });
    expect(canHint(state(h))).toBe(false);
    state(h).hint();
    expect(state(h)).toMatchObject({ hintStep: 2, hintsUsed: 1 });
  });

  it("resets with the next move and counts the next hint", async () => {
    const h = setup();
    await startGame(h);
    state(h).hint();
    state(h).hint();
    state(h).move("e2e4");
    expect(state(h).hintStep).toBe(0);
    expect(canHint(state(h))).toBe(false);
    state(h).hint();
    expect(state(h).hintsUsed).toBe(1);
    await botPlays(h, "e7e5");
    state(h).hint();
    expect(state(h)).toMatchObject({ hintStep: 1, hintsUsed: 2 });
  });

  it("gives no best move for a position where the bot is to move", async () => {
    const h = setup();
    await startGame(h);
    state(h).move("e2e4");
    const fen = h.full.pending?.fen ?? "";
    h.full.pending?.resolve(evalOf(fen, ["e7e5"]) as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(state(h).bestMove).toBeNull();
    expect(state(h).evaluation?.fen).toBe(fen);
  });
});

describe("undo", () => {
  it("takes back the bot's answer and the user's move", async () => {
    const h = setup();
    await startGame(h);
    expect(canUndo(state(h))).toBe(false);
    state(h).move("e2e4");
    await botPlays(h, "e7e5");
    state(h).hint();
    expect(canUndo(state(h))).toBe(true);
    state(h).undo();
    expect(state(h)).toMatchObject({
      moves: [],
      fens: [START_FEN],
      undosUsed: 1,
      hintStep: 0,
    });
    expect(h.full.pending?.fen).toBe(START_FEN);
  });

  it("stops the bot and takes back only the user's move", async () => {
    const h = setup();
    await startGame(h);
    state(h).move("e2e4");
    const search = h.bot.pending;
    state(h).undo();
    expect(h.bot.stops).toBeGreaterThan(0);
    expect(state(h)).toMatchObject({
      moves: [],
      botThinking: false,
      undosUsed: 1,
    });
    search?.resolve(evalOf(search.fen, ["e7e5"]) as never);
    await vi.advanceTimersByTimeAsync(1000);
    expect(state(h).moves).toEqual([]);
  });

  it("drops the bot move waiting for its delay", async () => {
    const h = setup();
    await startGame(h);
    state(h).move("e2e4");
    const search = h.bot.pending;
    search?.resolve(evalOf(search.fen, ["e7e5"]) as never);
    await vi.advanceTimersByTimeAsync(100);
    state(h).undo();
    await vi.advanceTimersByTimeAsync(1000);
    expect(state(h).moves).toEqual([]);
  });

  it("gives the clocks back their values", async () => {
    const h = setup();
    await startGame(h, { timeControl: "3+2" });
    await vi.advanceTimersByTimeAsync(5000);
    state(h).move("e2e4");
    await vi.advanceTimersByTimeAsync(3000);
    await botPlays(h, "e7e5");
    await vi.advanceTimersByTimeAsync(10_000);
    state(h).undo();
    const clock = state(h).clock;
    expect(clock?.running).toBe("white");
    // Back to the start: the 5 s spent on 1. e4 are given back.
    expect(clock?.remaining).toEqual({ white: 180_000, black: 180_000 });
    await vi.advanceTimersByTimeAsync(1000);
    const after = state(h).clock;
    expect(after && remainingTime(after, "white", Date.now())).toBe(179_000);
  });

  it("is not possible once the game is over", async () => {
    const h = setup();
    await startGame(h);
    state(h).move("e2e4");
    await botPlays(h, "e7e5");
    state(h).resign();
    expect(canUndo(state(h))).toBe(false);
    state(h).undo();
    expect(state(h).moves).toEqual(["e2e4", "e7e5"]);
  });
});

describe("clocks", () => {
  it("starts White's clock with the game and adds the increment", async () => {
    const h = setup();
    await startGame(h, { timeControl: "3+2" });
    expect(state(h).clock?.running).toBe("white");
    await vi.advanceTimersByTimeAsync(5000);
    state(h).move("e2e4");
    expect(state(h).clock?.remaining.white).toBe(177_000);
    expect(state(h).clock?.running).toBe("black");
    // The bot's clock runs while it thinks, delay included.
    await vi.advanceTimersByTimeAsync(300);
    await botPlays(h, "e7e5");
    expect(state(h).clock?.remaining.black).toBe(180_000 - 550 + 2000);
    expect(state(h).clock?.running).toBe("white");
  });

  it("has no clock without a time control", async () => {
    const h = setup();
    await startGame(h);
    expect(state(h).clock).toBeNull();
  });

  it("loses on time when the user's clock runs out", async () => {
    const h = setup();
    await startGame(h, { timeControl: "5+0" });
    state(h).move("e2e4");
    await botPlays(h, "e7e5");
    await vi.advanceTimersByTimeAsync(300_000);
    expect(state(h).status).toBe("over");
    expect(state(h).end).toEqual({ winner: "black", cause: "timeout" });
    expect(state(h).clock?.running).toBeNull();
    expect(state(h).resultOpen).toBe(true);
    expect(h.saved[0]?.result).toBe("0-1");
  });

  it("wins on time when the bot's clock runs out", async () => {
    const h = setup();
    await startGame(h, { timeControl: "5+0" });
    state(h).move("e2e4");
    await vi.advanceTimersByTimeAsync(300_000);
    expect(state(h).end).toEqual({ winner: "white", cause: "timeout" });
    expect(state(h).botThinking).toBe(false);
  });
});

describe("end of the game", () => {
  it("records a lost game by checkmate", async () => {
    const h = setup();
    await startGame(h, { timeControl: "3+2" });
    state(h).move("f2f3");
    await botPlays(h, "e7e5");
    state(h).hint();
    state(h).move("a2a3");
    await botPlays(h, "a7a6");
    state(h).undo();
    state(h).move("g2g4");
    await botPlays(h, "d8h4");
    expect(state(h).status).toBe("over");
    expect(state(h).end).toEqual({ winner: "black", cause: "checkmate" });
    await vi.advanceTimersByTimeAsync(0);
    expect(state(h).savedGameId).toBe("bot:uuid-1");
    expect(h.saved).toHaveLength(1);
    expect(h.saved[0]).toMatchObject({
      id: "bot:uuid-1",
      platform: "bot",
      white: "lia",
      black: "Bot ≈ 1000 (Lichess)",
      result: "0-1",
      timeControl: "180+2",
      timeClass: "blitz",
      userColor: "white",
      hintsUsed: 1,
      undosUsed: 1,
      playedAt: new Date(2026, 9, 24, 15, 0).getTime(),
    });
    expect(h.saved[0]?.pgn).toContain("1. f3 e5 2. g4 Qh4# 0-1");
  });

  it("records a resignation", async () => {
    const h = setup();
    await startGame(h, { color: "black" });
    await botPlays(h, "e2e4");
    state(h).resign();
    expect(state(h).end).toEqual({ winner: "white", cause: "resignation" });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved[0]?.result).toBe("1-0");
    expect(h.saved[0]?.userColor).toBe("black");
  });

  it("does not record a game without any move", async () => {
    const h = setup();
    await startGame(h);
    state(h).resign();
    await vi.advanceTimersByTimeAsync(0);
    expect(state(h).status).toBe("over");
    expect(h.saved).toEqual([]);
    expect(state(h).savedGameId).toBeNull();
  });

  it("keeps the report unavailable when the game cannot be saved", async () => {
    const h = setup({ failSave: true });
    await startGame(h);
    state(h).move("e2e4");
    state(h).resign();
    await vi.advanceTimersByTimeAsync(0);
    expect(state(h).savedGameId).toBeNull();
  });

  it("closes the result modal and goes back to the setup", async () => {
    const h = setup();
    await startGame(h, { tier: "elo2000" });
    state(h).resign();
    state(h).closeResult();
    expect(state(h).resultOpen).toBe(false);
    state(h).newGame();
    expect(state(h)).toMatchObject({ status: "setup", game: null });
    expect(state(h).setup.tier).toBe("elo2000");
    state(h).start();
    expect(h.engines).toHaveLength(2);
    expect(h.bot.options.at(-1)).toEqual(BOT_ENGINE_OPTIONS);
  });
});

describe("sounds", () => {
  it("plays the start, every move of both sides and the end", async () => {
    const h = setup();
    await startGame(h);
    expect(h.sounds).toEqual(["gameStart"]);
    state(h).move("e2e4");
    await botPlays(h, "d7d5");
    state(h).move("e4d5");
    await botPlays(h, "d8d5");
    state(h).move("f1b5");
    expect(h.sounds).toEqual([
      "gameStart",
      "move",
      "move",
      "capture",
      "capture",
      "check",
    ]);
  });

  it("plays the move, then the end, on a checkmate", async () => {
    const h = setup();
    await startGame(h);
    state(h).move("f2f3");
    await botPlays(h, "e7e5");
    state(h).move("g2g4");
    await botPlays(h, "d8h4");
    expect(h.sounds.slice(-2)).toEqual(["check", "gameEnd"]);
  });

  it("plays the end on a resignation, nothing on an undo", async () => {
    const h = setup();
    await startGame(h);
    state(h).move("e2e4");
    await botPlays(h, "e7e5");
    state(h).undo();
    state(h).resign();
    expect(h.sounds).toEqual(["gameStart", "move", "move", "gameEnd"]);
  });
});

describe("engine failure", () => {
  it("interrupts the game without recording it", async () => {
    const h = setup();
    await startGame(h);
    state(h).move("e2e4");
    h.bot.pending?.reject(new Error("worker crashed"));
    await vi.advanceTimersByTimeAsync(0);
    expect(state(h).status).toBe("aborted");
    expect(h.bot.disposed).toBe(true);
    expect(h.full.disposed).toBe(true);
    expect(h.saved).toEqual([]);
    state(h).newGame();
    state(h).start();
    expect(h.engines).toHaveLength(4);
  });

  it("ignores the searches cancelled by a newer one", async () => {
    const h = setup();
    await startGame(h);
    state(h).move("e2e4");
    await botPlays(h, "e7e5");
    expect(state(h).status).toBe("playing");
  });
});

describe("release", () => {
  it("frees the engines and resets the state", async () => {
    const h = setup();
    await startGame(h, { timeControl: "3+2" });
    state(h).move("e2e4");
    state(h).release();
    expect(h.bot.disposed).toBe(true);
    expect(h.full.disposed).toBe(true);
    expect(state(h)).toMatchObject({ status: "loading", game: null });
    await vi.advanceTimersByTimeAsync(400_000);
    expect(state(h).status).toBe("loading");
  });
});
