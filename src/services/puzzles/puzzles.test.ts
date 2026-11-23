import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodePuzzle, type Puzzle } from "../../domain/puzzles/dataset.ts";
import { INITIAL_PUZZLE_RATING } from "../../domain/puzzles/rating.ts";
import {
  createPuzzleAttemptsRepo,
  createPuzzlesRepo,
  type PuzzleAttemptsRepo,
  type PuzzlesRepo,
} from "../db/puzzlesRepo.ts";
import { ChessTrainerDb, type PuzzleAttemptRecord } from "../db/schema.ts";
import { createSettingsRepo, type SettingsRepo } from "../db/settingsRepo.ts";
import { findPuzzle, THEME_READ_LIMIT } from "./findPuzzle.ts";
import { ensurePuzzles, IMPORT_CHUNK } from "./importPuzzles.ts";

let dbCounter = 0;
let db: ChessTrainerDb;
let puzzles: PuzzlesRepo;
let attempts: PuzzleAttemptsRepo;
let settings: SettingsRepo;

beforeEach(() => {
  dbCounter += 1;
  db = new ChessTrainerDb(`puzzles-test-${dbCounter}`);
  puzzles = createPuzzlesRepo(db);
  attempts = createPuzzleAttemptsRepo(db);
  settings = createSettingsRepo(db);
});

afterEach(async () => {
  await db.delete();
});

function puzzle(
  id: string,
  rating: number,
  themes: Puzzle["themes"] = [],
): Puzzle {
  return {
    id,
    fen: "7k/5ppp/8/8/8/8/5PPP/1R2R1K1 b - - 0 1",
    moves: ["f7f6", "b1b8"],
    rating,
    ratingDeviation: 75,
    themes,
    game: `game/${id}#1`,
  };
}

function attempt(
  puzzleId: string,
  playedAt: number,
): Omit<PuzzleAttemptRecord, "id"> {
  return {
    puzzleId,
    playedAt,
    success: true,
    failure: null,
    puzzleRating: 1500,
    themes: [],
    ratingBefore: INITIAL_PUZZLE_RATING,
    ratingAfter: INITIAL_PUZZLE_RATING,
  };
}

describe("puzzlesRepo", () => {
  it("finds puzzles by rating range and by theme", async () => {
    await puzzles.bulkPut([
      puzzle("a", 1400, ["fork"]),
      puzzle("b", 1500, ["fork", "pin"]),
      puzzle("c", 1600, ["pin"]),
    ]);
    expect(await puzzles.count()).toBe(3);
    expect((await puzzles.idsInRange(1400, 1500)).sort()).toEqual(["a", "b"]);
    expect((await puzzles.inRange(1501, 1600)).map((p) => p.id)).toEqual(["c"]);
    expect(await puzzles.countWithTheme("pin")).toBe(2);
    expect((await puzzles.withTheme("fork")).map((p) => p.id).sort()).toEqual([
      "a",
      "b",
    ]);
    expect(await puzzles.get("b")).toEqual(puzzle("b", 1500, ["fork", "pin"]));
    await puzzles.clear();
    expect(await puzzles.count()).toBe(0);
  });
});

describe("puzzleAttemptsRepo", () => {
  it("lists the attempts oldest first and the puzzles attempted", async () => {
    await attempts.add(attempt("b", 2000));
    await attempts.add(attempt("a", 1000));
    await attempts.add(attempt("b", 3000));
    expect((await attempts.all()).map((a) => a.playedAt)).toEqual([
      1000, 2000, 3000,
    ]);
    expect(await attempts.attemptedPuzzleIds()).toEqual(new Set(["a", "b"]));
  });
});

describe("findPuzzle", () => {
  const first = () => 0;

  beforeEach(async () => {
    await puzzles.bulkPut([
      puzzle("near", 1550, ["fork"]),
      puzzle("far", 1900, ["pin"]),
      puzzle("farther", 2400, ["fork"]),
    ]);
  });

  it("takes a puzzle within 100 points when there is one", async () => {
    const found = await findPuzzle(
      { puzzles, random: first },
      { target: 1500, theme: null, exclude: new Set() },
    );
    expect(found?.id).toBe("near");
  });

  it("widens the window when the closest puzzles were attempted", async () => {
    const found = await findPuzzle(
      { puzzles, random: first },
      { target: 1500, theme: null, exclude: new Set(["near"]) },
    );
    expect(found?.id).toBe("far");
  });

  it("keeps to the theme chosen", async () => {
    const found = await findPuzzle(
      { puzzles, random: first },
      { target: 1500, theme: "fork", exclude: new Set(["near"]) },
    );
    expect(found?.id).toBe("farther");
  });

  it("reads the rating windows for a theme with many puzzles", async () => {
    const countWithTheme = vi.fn(async () => THEME_READ_LIMIT + 1);
    const found = await findPuzzle(
      { puzzles: { ...puzzles, countWithTheme }, random: first },
      { target: 2400, theme: "fork", exclude: new Set() },
    );
    expect(found?.id).toBe("farther");
  });

  it("returns null when every puzzle was attempted", async () => {
    const all = new Set(["near", "far", "farther"]);
    expect(
      await findPuzzle(
        { puzzles, random: first },
        { target: 1500, theme: null, exclude: all },
      ),
    ).toBeNull();
    expect(
      await findPuzzle(
        { puzzles, random: first },
        { target: 1500, theme: "pin", exclude: all },
      ),
    ).toBeNull();
  });
});

describe("ensurePuzzles", () => {
  const bandA = [puzzle("a", 450), puzzle("b", 500)];
  const bandB = Array.from({ length: IMPORT_CHUNK + 1 }, (_, i) =>
    puzzle(`c${i}`, 1500),
  );
  const index = (version: string) => ({
    version,
    count: bandA.length + bandB.length,
    files: [
      { name: "puzzles-0400.json", band: 400, count: bandA.length },
      { name: "puzzles-1400.json", band: 1400, count: bandB.length },
    ],
  });

  function files(version: string) {
    const content: Record<string, unknown> = {
      "index.json": index(version),
      "puzzles-0400.json": bandA.map(encodePuzzle),
      "puzzles-1400.json": bandB.map(encodePuzzle),
    };
    return vi.fn(async (name: string) => content[name]);
  }

  it("imports every file with its progress, then saves the version", async () => {
    const fetchJson = files("v1");
    const progress: number[] = [];
    await ensurePuzzles({ fetchJson, puzzles, settings }, (done) =>
      progress.push(done),
    );
    expect(await puzzles.count()).toBe(bandA.length + bandB.length);
    expect(progress).toEqual([0, 2, 2 + IMPORT_CHUNK, 3 + IMPORT_CHUNK]);
    expect(await settings.get("puzzleDataset")).toBe("v1");
  });

  it("reads only the index when the puzzles are already there", async () => {
    await ensurePuzzles(
      { fetchJson: files("v1"), puzzles, settings },
      () => {},
    );
    const fetchJson = files("v1");
    const onProgress = vi.fn();
    await ensurePuzzles({ fetchJson, puzzles, settings }, onProgress);
    expect(fetchJson).toHaveBeenCalledTimes(1);
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("imports again when the version changes, keeping the attempts", async () => {
    await ensurePuzzles(
      { fetchJson: files("v1"), puzzles, settings },
      () => {},
    );
    await attempts.add(attempt("a", 1000));
    await ensurePuzzles(
      { fetchJson: files("v2"), puzzles, settings },
      () => {},
    );
    expect(await settings.get("puzzleDataset")).toBe("v2");
    expect(await puzzles.count()).toBe(bandA.length + bandB.length);
    expect(await attempts.attemptedPuzzleIds()).toEqual(new Set(["a"]));
  });

  it("does not save the version when a file does not match the index", async () => {
    const fetchJson = vi.fn(async (name: string) =>
      name === "index.json" ? index("v1") : [encodePuzzle(puzzle("x", 450))],
    );
    await expect(
      ensurePuzzles({ fetchJson, puzzles, settings }, () => {}),
    ).rejects.toThrow(/expected/);
    expect(await settings.get("puzzleDataset")).toBeUndefined();
  });
});
