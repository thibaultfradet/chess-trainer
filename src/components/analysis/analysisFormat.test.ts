import { describe, expect, it } from "vitest";
import { CLASSIFICATIONS, type Classification } from "../../domain/types.ts";
import type { AnalysisRecord, GameRecord } from "../../services/db/schema.ts";
import { assistanceText, countRows, formatAccuracy } from "./analysisFormat.ts";

function counts(
  values: Partial<Record<Classification, number>>,
): Record<Classification, number> {
  return Object.fromEntries(
    CLASSIFICATIONS.map((c) => [c, values[c] ?? 0]),
  ) as Record<Classification, number>;
}

describe("formatAccuracy", () => {
  it("writes one decimal with a comma", () => {
    expect(formatAccuracy(87.44)).toBe("87,4");
    expect(formatAccuracy(100)).toBe("100,0");
  });

  it("writes a dash without accuracy", () => {
    expect(formatAccuracy(null)).toBe("—");
  });
});

describe("countRows", () => {
  it("lists the 11 categories in display order, zeros included", () => {
    const analysis: AnalysisRecord = {
      gameId: "pgn:a",
      depth: 18,
      algoVersion: 1,
      moves: [],
      players: {
        white: { accuracy: 90, counts: counts({ best: 3, blunder: 1 }) },
        black: { accuracy: 80, counts: counts({ book: 2, miss: 1 }) },
      },
    };
    expect(countRows(analysis)).toEqual([
      { classification: "brilliant", white: 0, black: 0 },
      { classification: "excellent", white: 0, black: 0 },
      { classification: "best", white: 3, black: 0 },
      { classification: "veryGood", white: 0, black: 0 },
      { classification: "good", white: 0, black: 0 },
      { classification: "book", white: 0, black: 2 },
      { classification: "forced", white: 0, black: 0 },
      { classification: "inaccuracy", white: 0, black: 0 },
      { classification: "mistake", white: 0, black: 0 },
      { classification: "blunder", white: 1, black: 0 },
      { classification: "miss", white: 0, black: 1 },
    ]);
  });
});

describe("assistanceText", () => {
  const game: GameRecord = {
    id: "bot:1",
    platform: "bot",
    white: "Moi",
    black: "Stockfish (Club ≈ 1600)",
    whiteElo: null,
    blackElo: null,
    result: "1-0",
    playedAt: 0,
    timeControl: null,
    timeClass: null,
    userColor: "white",
    pgn: "",
    hintsUsed: 2,
    undosUsed: 1,
  };

  it("counts the hints and undos of a game against the bot", () => {
    expect(assistanceText(game)).toBe("Indices : 2 · Annulations : 1");
    expect(
      assistanceText({ ...game, hintsUsed: undefined, undosUsed: undefined }),
    ).toBe("Indices : 0 · Annulations : 0");
  });

  it("is absent for the other games", () => {
    expect(assistanceText({ ...game, platform: "lichess" })).toBeNull();
  });
});
