import { describe, expect, it } from "vitest";
import {
  arrowOutline,
  drawingOf,
  squareAt,
  svgPoints,
  toggleDrawing,
  type BoardPoint,
  type Drawing,
  type DrawingKeys,
} from "./annotations.ts";

const NO_KEY: DrawingKeys = { shiftKey: false, ctrlKey: false, altKey: false };

/** Vertices rounded and sorted, to compare outlines whatever their order. */
function vertices(outline: readonly BoardPoint[]): string[] {
  return outline
    .map(
      ([x, y]) =>
        `${Math.round(x * 1000) / 1000 + 0} ${Math.round(y * 1000) / 1000 + 0}`,
    )
    .sort();
}

function shape(points: number[][]): string[] {
  return vertices(points.map(([x, y]) => [x!, y!] as const));
}

// Outlines measured on the chess.com analysis board (white at the bottom).
const CHESS_COM = {
  e2e4: [
    [57.625, 76.75],
    [57.625, 60.75],
    [59.5, 60.75],
    [56.25, 56.25],
    [53, 60.75],
    [54.875, 60.75],
    [54.875, 76.75],
  ],
  g1f3: [
    [82.625, 89.25],
    [82.625, 67.375],
    [73.25, 67.375],
    [73.25, 65.5],
    [68.75, 68.75],
    [73.25, 72],
    [73.25, 70.125],
    [79.875, 70.125],
    [79.875, 89.25],
  ],
  b1c3: [
    [17.375, 89.25],
    [17.375, 67.375],
    [26.75, 67.375],
    [26.75, 65.5],
    [31.25, 68.75],
    [26.75, 72],
    [26.75, 70.125],
    [20.125, 70.125],
    [20.125, 89.25],
  ],
  g8h6: [
    [79.875, 10.75],
    [79.875, 32.625],
    [89.25, 32.625],
    [89.25, 34.5],
    [93.75, 31.25],
    [89.25, 28],
    [89.25, 29.875],
    [82.625, 29.875],
    [82.625, 10.75],
  ],
  c1h6: [
    [35.404, 91.54],
    [91.54, 35.404],
    [92.866, 36.73],
    [93.75, 31.25],
    [88.27, 32.134],
    [89.596, 33.46],
    [33.46, 89.596],
  ],
};

describe("arrowOutline", () => {
  it.each(Object.entries(CHESS_COM))(
    "draws %s like chess.com",
    (move, expected) => {
      const outline = arrowOutline(
        move.slice(0, 2) as "e2",
        move.slice(2, 4) as "e4",
        "white",
      );
      expect(vertices(outline)).toEqual(shape(expected));
    },
  );

  it("bends a knight arrow along its two squares first", () => {
    // g8-e7: two squares to the left, then one down.
    const outline = arrowOutline("g8", "e7", "white");
    const tip = outline[4]!;
    const corner = outline[1]!;
    expect(tip).toEqual([56.25, 18.75]);
    expect(corner[1]).toBeCloseTo(4.875);
    expect(corner[0]).toBeCloseTo(54.875);
  });

  it("mirrors the outline when Black is at the bottom", () => {
    const white = arrowOutline("g1", "f3", "white");
    const black = arrowOutline("g1", "f3", "black");
    expect(vertices(black)).toEqual(
      vertices(white.map(([x, y]) => [100 - x, 100 - y] as const)),
    );
  });

  it("keeps any other angle straight", () => {
    const outline = arrowOutline("a1", "b4", "white");
    expect(outline).toHaveLength(7);
    expect(outline[3]![0]).toBeCloseTo(18.75);
    expect(outline[3]![1]).toBeCloseTo(56.25);
  });
});

describe("svgPoints", () => {
  it("writes the points with three decimals at most", () => {
    expect(
      svgPoints([
        [1, 2.5],
        [1 / 3, 0],
      ]),
    ).toBe("1 2.5, 0.333 0");
  });
});

describe("drawingOf", () => {
  it("colors a square when the stroke ends where it started", () => {
    expect(drawingOf("e4", "e4", NO_KEY)).toEqual({
      kind: "square",
      square: "e4",
      color: "red",
    });
  });

  it.each([
    [{}, "orange", "red"],
    [{ shiftKey: true }, "green", "green"],
    [{ ctrlKey: true }, "red", "orange"],
    [{ altKey: true }, "blue", "blue"],
    [{ shiftKey: true, ctrlKey: true }, "red", "orange"],
    [{ shiftKey: true, altKey: true }, "blue", "blue"],
    [{ ctrlKey: true, altKey: true }, "blue", "blue"],
  ])("with %o: arrow %s, square %s", (keys, arrow, square) => {
    const pressed = { ...NO_KEY, ...keys };
    expect(drawingOf("e2", "e4", pressed).color).toBe(arrow);
    expect(drawingOf("e2", "e2", pressed).color).toBe(square);
  });
});

describe("toggleDrawing", () => {
  const arrow: Drawing = {
    kind: "arrow",
    from: "e2",
    to: "e4",
    color: "orange",
  };
  const square: Drawing = { kind: "square", square: "d5", color: "red" };

  it("adds a new drawing on top", () => {
    expect(toggleDrawing([arrow], square)).toEqual([arrow, square]);
  });

  it("erases a drawing drawn again in the same color", () => {
    expect(toggleDrawing([arrow, square], { ...arrow })).toEqual([square]);
    expect(toggleDrawing([arrow, square], { ...square })).toEqual([arrow]);
  });

  it("replaces a drawing drawn again in another color, on top", () => {
    const green: Drawing = { ...arrow, color: "green" };
    expect(toggleDrawing([arrow, square], green)).toEqual([square, green]);
  });

  it("tells the arrows apart by their direction", () => {
    const back: Drawing = {
      kind: "arrow",
      from: "e4",
      to: "e2",
      color: "orange",
    };
    expect(toggleDrawing([arrow], back)).toEqual([arrow, back]);
  });
});

describe("squareAt", () => {
  it("finds the square under a point, White at the bottom", () => {
    expect(squareAt(0, 0, "white")).toBe("a8");
    expect(squareAt(0.99, 0.99, "white")).toBe("h1");
    expect(squareAt(0.55, 0.8, "white")).toBe("e2");
  });

  it("finds the square under a point, Black at the bottom", () => {
    expect(squareAt(0, 0, "black")).toBe("h1");
    expect(squareAt(0.99, 0.99, "black")).toBe("a8");
    expect(squareAt(0.55, 0.8, "black")).toBe("d7");
  });

  it("returns null outside of the board", () => {
    expect(squareAt(-0.01, 0.5, "white")).toBeNull();
    expect(squareAt(0.5, 1, "white")).toBeNull();
    expect(squareAt(Number.NaN, 0.5, "white")).toBeNull();
  });
});
