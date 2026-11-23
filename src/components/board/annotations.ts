// Arrows and colored squares drawn with the right button, like chess.com
// (docs/UI.md §3): the square under the pointer, the colors given by the
// modifier keys, the toggling and the shape of the arrows.
import type { Color, SquareName } from "chessops";

/** Colors of the drawings; their values are theme tokens (docs/UI.md §1). */
export type DrawingColor = "orange" | "green" | "red" | "blue";

export type Drawing =
  | { kind: "arrow"; from: SquareName; to: SquareName; color: DrawingColor }
  | { kind: "square"; square: SquareName; color: DrawingColor };

/** Modifier keys held when the right button is released. */
export interface DrawingKeys {
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
}

/** A point of the board: 0 to 100 from the top-left corner, as displayed. */
export type BoardPoint = readonly [number, number];

/** Side of a square, in board coordinates. */
export const SQUARE_SIZE = 12.5;

// Proportions of the chess.com arrows, in board coordinates.
/** Gap between the center of the start square and the arrow. */
const ARROW_START = 4.5;
const HEAD_LENGTH = 4.5;
const HEAD_HALF_WIDTH = 3.25;
const SHAFT_HALF_WIDTH = 1.375;

const FILES = "abcdefgh";

/** Alt wins over Ctrl, Ctrl over Shift; Cmd changes nothing. */
function pressedKey({ shiftKey, ctrlKey, altKey }: DrawingKeys) {
  if (altKey) {
    return "alt";
  }
  if (ctrlKey) {
    return "ctrl";
  }
  return shiftKey ? "shift" : "none";
}

const ARROW_COLORS = {
  none: "orange",
  shift: "green",
  ctrl: "red",
  alt: "blue",
} as const satisfies Record<string, DrawingColor>;

/** Squares do not use the colors of the arrows for the same keys. */
const SQUARE_COLORS = {
  none: "red",
  shift: "green",
  ctrl: "orange",
  alt: "blue",
} as const satisfies Record<string, DrawingColor>;

/**
 * Drawing of a right-button stroke: a colored square when it ends on its
 * start square, an arrow otherwise.
 */
export function drawingOf(
  from: SquareName,
  to: SquareName,
  keys: DrawingKeys,
): Drawing {
  const key = pressedKey(keys);
  return from === to
    ? { kind: "square", square: from, color: SQUARE_COLORS[key] }
    : { kind: "arrow", from, to, color: ARROW_COLORS[key] };
}

function sameTarget(a: Drawing, b: Drawing): boolean {
  if (a.kind === "arrow") {
    return b.kind === "arrow" && a.from === b.from && a.to === b.to;
  }
  return b.kind === "square" && a.square === b.square;
}

/**
 * Adds a drawing. Drawn again in the same color it is erased; in another
 * color it replaces the previous one and goes on top.
 */
export function toggleDrawing(
  drawings: readonly Drawing[],
  drawing: Drawing,
): Drawing[] {
  const previous = drawings.find((other) => sameTarget(other, drawing));
  const others = drawings.filter((other) => !sameTarget(other, drawing));
  return previous?.color === drawing.color ? others : [...others, drawing];
}

/**
 * Square under a point of the board, given as fractions of its width and
 * height, or null outside of the board.
 */
export function squareAt(
  x: number,
  y: number,
  orientation: Color,
): SquareName | null {
  if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) {
    return null;
  }
  const column = Math.floor(x * 8);
  const row = Math.floor(y * 8);
  const file = orientation === "white" ? column : 7 - column;
  const rank = orientation === "white" ? 8 - row : row + 1;
  return `${FILES[file]}${rank}` as SquareName;
}

/** Center of a square, as displayed. */
function squareCenter(square: SquareName, orientation: Color): BoardPoint {
  const file = square.charCodeAt(0) - "a".charCodeAt(0);
  const rank = Number(square[1]);
  const column = orientation === "white" ? file : 7 - file;
  const row = orientation === "white" ? 8 - rank : rank - 1;
  return [(column + 0.5) * SQUARE_SIZE, (row + 0.5) * SQUARE_SIZE];
}

/**
 * Points given by their distance `a` along a unit vector and `b` across it,
 * from an origin.
 */
function pointFrom(
  origin: BoardPoint,
  along: BoardPoint,
  across: BoardPoint,
): (a: number, b: number) => BoardPoint {
  return (a, b) => [
    origin[0] + along[0] * a + across[0] * b,
    origin[1] + along[1] * a + across[1] * b,
  ];
}

/**
 * Outline of an arrow, its tip on the center of the target square. A knight
 * jump bends like an L: two squares first, then one.
 */
export function arrowOutline(
  from: SquareName,
  to: SquareName,
  orientation: Color,
): BoardPoint[] {
  const start = squareCenter(from, orientation);
  const end = squareCenter(to, orientation);
  const dx = (end[0] - start[0]) / SQUARE_SIZE;
  const dy = (end[1] - start[1]) / SQUARE_SIZE;

  const knight =
    (Math.abs(dx) === 1 && Math.abs(dy) === 2) ||
    (Math.abs(dx) === 2 && Math.abs(dy) === 1);
  if (knight) {
    const vertical = Math.abs(dy) === 2;
    const at = pointFrom(
      start,
      vertical ? [0, Math.sign(dy)] : [Math.sign(dx), 0],
      vertical ? [Math.sign(dx), 0] : [0, Math.sign(dy)],
    );
    const corner = 2 * SQUARE_SIZE;
    const headBase = SQUARE_SIZE - HEAD_LENGTH;
    return [
      at(ARROW_START, -SHAFT_HALF_WIDTH),
      at(corner + SHAFT_HALF_WIDTH, -SHAFT_HALF_WIDTH),
      at(corner + SHAFT_HALF_WIDTH, headBase),
      at(corner + HEAD_HALF_WIDTH, headBase),
      at(corner, SQUARE_SIZE),
      at(corner - HEAD_HALF_WIDTH, headBase),
      at(corner - SHAFT_HALF_WIDTH, headBase),
      at(corner - SHAFT_HALF_WIDTH, SHAFT_HALF_WIDTH),
      at(ARROW_START, SHAFT_HALF_WIDTH),
    ];
  }

  const length = Math.hypot(dx, dy) * SQUARE_SIZE;
  const along: BoardPoint = [
    (dx * SQUARE_SIZE) / length,
    (dy * SQUARE_SIZE) / length,
  ];
  const at = pointFrom(start, along, [-along[1], along[0]]);
  const headBase = length - HEAD_LENGTH;
  return [
    at(ARROW_START, -SHAFT_HALF_WIDTH),
    at(headBase, -SHAFT_HALF_WIDTH),
    at(headBase, -HEAD_HALF_WIDTH),
    at(length, 0),
    at(headBase, HEAD_HALF_WIDTH),
    at(headBase, SHAFT_HALF_WIDTH),
    at(ARROW_START, SHAFT_HALF_WIDTH),
  ];
}

/** `points` attribute of an SVG polygon. */
export function svgPoints(outline: readonly BoardPoint[]): string {
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return outline.map(([x, y]) => `${round(x)} ${round(y)}`).join(", ");
}
