import { describe, expect, it } from "vitest";
import { CLASSIFICATIONS, type Classification } from "../../domain/types.ts";
import type { AnalysisRecord } from "../../services/db/schema.ts";
import {
  countRows,
  formatAccuracy,
  rawSummaryLines,
} from "./analysisFormat.ts";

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

describe("rawSummaryLines", () => {
  it("lists the accuracy and the categories played, in display order", () => {
    const analysis: AnalysisRecord = {
      gameId: "pgn:a",
      depth: 18,
      algoVersion: 1,
      moves: [],
      players: {
        white: {
          accuracy: 87.42,
          counts: counts({ blunder: 1, book: 2, best: 3 }),
        },
        black: { accuracy: null, counts: counts({ blunder: 2, book: 2 }) },
      },
    };
    expect(rawSummaryLines(analysis)).toEqual([
      "Précision : Blancs 87,4 · Noirs —",
      "Meilleur coup : 3 · 0",
      "Théorie : 2 · 2",
      "Gaffe : 1 · 2",
    ]);
  });
});
