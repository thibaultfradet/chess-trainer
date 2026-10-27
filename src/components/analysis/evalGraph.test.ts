import type { Color } from "chessops";
import { describe, expect, it } from "vitest";
import type { ClassifiedMove } from "../../domain/classify.ts";
import { CLASSIFICATIONS, type Classification } from "../../domain/types.ts";
import {
  areaPath,
  GRAPH_DOT_CLASSIFICATIONS,
  GRAPH_HEIGHT,
  graphDots,
  graphPoints,
  plyAtX,
  plyX,
  whiteWinPercents,
  winY,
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

describe("winY", () => {
  it("puts White's win at the top and Black's at the bottom", () => {
    expect(GRAPH_HEIGHT).toBe(120);
    expect(winY(100, 120)).toBe(0);
    expect(winY(50, 120)).toBe(60);
    expect(winY(0, 120)).toBe(120);
    expect(winY(75, 120)).toBe(30);
  });
});

describe("graphPoints", () => {
  it("places one point per position", () => {
    expect(graphPoints([50, 75, 0], 200, 120)).toEqual([
      { x: 0, y: 60 },
      { x: 100, y: 30 },
      { x: 200, y: 120 },
    ]);
  });
});

describe("areaPath", () => {
  it("closes the curve along the bottom edge", () => {
    const points = graphPoints([50, 75, 0], 200, 120);
    expect(areaPath(points, 120)).toBe(
      "M0,120 L0,60 L100,30 L200,120 L200,120 Z",
    );
  });

  it("rounds the coordinates to the hundredth", () => {
    const points = graphPoints([50, 62.3456, 40], 100, 120);
    expect(areaPath(points, 120)).toBe(
      "M0,120 L0,60 L50,45.19 L100,72 L100,120 Z",
    );
  });

  it("is empty without points", () => {
    expect(areaPath([], 120)).toBe("");
  });
});

describe("graphDots", () => {
  it("marks Brilliant, Excellent, Mistake, Blunder and Miss only", () => {
    expect([...GRAPH_DOT_CLASSIFICATIONS].sort()).toEqual(
      ["blunder", "brilliant", "excellent", "miss", "mistake"].sort(),
    );
    const moves = CLASSIFICATIONS.map((c, i) => move(i, c, 50, 50));
    expect(
      graphDots(moves, 110, 120).map(({ ply, classification }) => [
        ply,
        classification,
      ]),
    ).toEqual([
      [3, "brilliant"],
      [4, "excellent"],
      [6, "miss"],
      [10, "mistake"],
      [11, "blunder"],
    ]);
  });

  it("places a dot on the curve, at the position after its move", () => {
    // White's win%: 50, 65 after Black's mistake, then 60.
    const moves = [
      move(0, "best", 50, 50),
      move(1, "mistake", 50, 35),
      move(2, "good", 65, 60),
    ];
    expect(graphDots(moves, 300, 120)).toEqual([
      { ply: 2, classification: "mistake", x: 200, y: 42 },
    ]);
  });

  it("keeps the dots on the edges inside the graph", () => {
    // Black blunders into a mate: White's win% reaches 100 on the last move.
    const moves = [move(0, "best", 50, 50), move(1, "blunder", 50, 0)];
    expect(graphDots(moves, 200, 120)).toEqual([
      { ply: 2, classification: "blunder", x: 196, y: 4 },
    ]);
    const first = [{ ...move(0, "blunder", 50, 0), color: "black" as const }];
    expect(graphDots(first, 200, 120)[0]).toMatchObject({ x: 196, y: 4 });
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
