import { describe, expect, it } from "vitest";
import {
  decodePuzzle,
  encodePuzzle,
  gamePathOf,
  parsePuzzleIndex,
  PUZZLE_BANDS,
  puzzleBand,
  puzzleFileName,
  puzzleGameUrl,
  type Puzzle,
} from "./dataset.ts";
import { PUZZLE_THEMES } from "./themes.ts";

const PUZZLE: Puzzle = {
  id: "00008",
  fen: "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24",
  moves: ["f2g3", "e6e7", "b2b1", "b3c1", "b1c1", "h6c1"],
  rating: 1819,
  ratingDeviation: 77,
  themes: ["crushing", "hangingPiece", "long", "middlegame"],
  game: "game/787zsVup/black#48",
};

describe("themes", () => {
  it("lists the 73 lichess themes once", () => {
    expect(PUZZLE_THEMES).toHaveLength(73);
    expect(new Set(PUZZLE_THEMES).size).toBe(73);
  });
});

describe("bands", () => {
  it("cuts 400-2999 in 13 bands of 200 points", () => {
    expect(PUZZLE_BANDS).toEqual([
      400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800,
    ]);
    expect(puzzleBand(400)).toBe(400);
    expect(puzzleBand(599)).toBe(400);
    expect(puzzleBand(1819)).toBe(1800);
    expect(puzzleBand(2999)).toBe(2800);
    expect(puzzleBand(399)).toBeNull();
    expect(puzzleBand(3000)).toBeNull();
  });

  it("names the files with four digits", () => {
    expect(puzzleFileName(400)).toBe("puzzles-0400.json");
    expect(puzzleFileName(2800)).toBe("puzzles-2800.json");
  });
});

describe("encodePuzzle and decodePuzzle", () => {
  it("round-trips a puzzle", () => {
    const entry = encodePuzzle(PUZZLE);
    expect(entry).toEqual([
      "00008",
      PUZZLE.fen,
      "f2g3 e6e7 b2b1 b3c1 b1c1 h6c1",
      1819,
      77,
      "crushing hangingPiece long middlegame",
      "game/787zsVup/black#48",
    ]);
    expect(decodePuzzle(JSON.parse(JSON.stringify(entry)))).toEqual(PUZZLE);
  });

  it("accepts a puzzle without themes", () => {
    const entry = encodePuzzle({ ...PUZZLE, themes: [] });
    expect(decodePuzzle(entry).themes).toEqual([]);
  });

  it("rejects malformed entries", () => {
    const entry = encodePuzzle(PUZZLE);
    expect(() => decodePuzzle({})).toThrow();
    expect(() => decodePuzzle(entry.slice(0, 6))).toThrow();
    expect(() =>
      decodePuzzle([...entry.slice(0, 3), "1819", ...entry.slice(4)]),
    ).toThrow();
    expect(() =>
      decodePuzzle([...entry.slice(0, 2), "f2g3", ...entry.slice(3)]),
    ).toThrow(/no solution/);
    expect(() =>
      decodePuzzle([...entry.slice(0, 5), "fork unknownTheme", entry[6]]),
    ).toThrow(/unknownTheme/);
  });
});

describe("parsePuzzleIndex", () => {
  const index = {
    version: "abc123",
    count: 3,
    files: [
      { name: "puzzles-0400.json", band: 400, count: 1 },
      { name: "puzzles-0600.json", band: 600, count: 2 },
    ],
  };

  it("accepts a consistent index", () => {
    expect(parsePuzzleIndex(index)).toEqual(index);
  });

  it("rejects counts that do not add up or unexpected file names", () => {
    expect(() => parsePuzzleIndex({ ...index, count: 4 })).toThrow();
    expect(() =>
      parsePuzzleIndex({
        ...index,
        files: [{ name: "../secret.json", band: 400, count: 3 }],
      }),
    ).toThrow();
    expect(() => parsePuzzleIndex(null)).toThrow();
  });
});

describe("game links", () => {
  it("keeps the path of the lichess URL", () => {
    expect(gamePathOf("https://lichess.org/game/787zsVup/black#48")).toBe(
      "game/787zsVup/black#48",
    );
    expect(puzzleGameUrl(PUZZLE)).toBe(
      "https://lichess.org/game/787zsVup/black#48",
    );
    expect(() => gamePathOf("https://example.com/x")).toThrow();
  });
});
