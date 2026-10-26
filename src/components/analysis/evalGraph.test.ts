import type { Color } from "chessops";
import { describe, expect, it } from "vitest";
import type { ClassifiedMove } from "../../domain/classify.ts";
import { CLASSIFICATIONS, type Classification } from "../../domain/types.ts";
import {
  GRAPH_DOT_CLASSIFICATIONS,
  graphDots,
  plyAtX,
  plyX,
  whiteWinPercents,
} from "./evalGraph.ts";

function move(
  index: number,
  classification: Classification,
  winBefore: number,
  winAfter: number,
): ClassifiedMove {
  const color: Color = index % 2 === 0 ? "white" : "black";
  return {
    index,
    color,
    classification,
    winBefore,
    winAfter,
    loss: Math.max(0, winBefore - winAfter),
    uci: "e2e4",
    fenBefore: "",
    fenAfter: "",
    accuracy: null,
  };
}

describe("whiteWinPercents", () => {
  it("has one value per position, from White's point of view", () => {
    // White 55 → 52 after 1. e4; Black 48 → 30 after 1… f6.
    const moves = [move(0, "best", 55, 52), move(1, "blunder", 48, 30)];
    expect(whiteWinPercents(moves)).toEqual([55, 52, 70]);
  });

  it("starts from Black's point of view when Black moves first", () => {
    const moves = [{ ...move(0, "good", 40, 38), color: "black" as const }];
    expect(whiteWinPercents(moves)).toEqual([60, 62]);
  });

  it("is empty without moves", () => {
    expect(whiteWinPercents([])).toEqual([]);
  });
});

describe("graphDots", () => {
  it("marks Brilliant, Excellent, Mistake, Blunder and Miss only", () => {
    expect([...GRAPH_DOT_CLASSIFICATIONS].sort()).toEqual(
      ["blunder", "brilliant", "excellent", "miss", "mistake"].sort(),
    );
    const moves = CLASSIFICATIONS.map((c, i) => move(i, c, 50, 50));
    expect(graphDots(moves)).toEqual([
      { ply: 3, classification: "brilliant" },
      { ply: 4, classification: "excellent" },
      { ply: 6, classification: "miss" },
      { ply: 10, classification: "mistake" },
      { ply: 11, classification: "blunder" },
    ]);
  });

  it("places a dot at the position after its move", () => {
    const moves = [move(0, "best", 50, 50), move(1, "mistake", 50, 35)];
    expect(graphDots(moves)).toEqual([{ ply: 2, classification: "mistake" }]);
  });
});

describe("plyX", () => {
  it("spreads the positions over the width", () => {
    expect(plyX(0, 40, 360)).toBe(0);
    expect(plyX(10, 40, 360)).toBe(90);
    expect(plyX(40, 40, 360)).toBe(360);
  });

  it("centres a game without moves", () => {
    expect(plyX(0, 0, 360)).toBe(180);
  });
});

describe("plyAtX", () => {
  it("finds the nearest position", () => {
    expect(plyAtX(0, 40, 360)).toBe(0);
    expect(plyAtX(89, 40, 360)).toBe(10);
    expect(plyAtX(94, 40, 360)).toBe(10);
    expect(plyAtX(95, 40, 360)).toBe(11);
    expect(plyAtX(360, 40, 360)).toBe(40);
  });

  it("is the inverse of plyX", () => {
    for (let ply = 0; ply <= 57; ply++) {
      expect(plyAtX(plyX(ply, 57, 368), 57, 368)).toBe(ply);
    }
  });

  it("stays within the game outside the graph", () => {
    expect(plyAtX(-20, 40, 360)).toBe(0);
    expect(plyAtX(500, 40, 360)).toBe(40);
  });

  it("returns the initial position on an empty graph", () => {
    expect(plyAtX(100, 0, 360)).toBe(0);
    expect(plyAtX(100, 40, 0)).toBe(0);
  });
});
