// Pure helpers of the evaluation graph, docs/UI.md §4 and decision R8: the
// white area rises from the bottom up to White's win%. Positions are plies:
// 0 is the initial position, i the one after move i (index i − 1).
import type { ClassifiedMove } from "../../domain/classify.ts";
import type { Classification } from "../../domain/types.ts";
import { povWinPercent } from "../../domain/winPercent.ts";

/** Height of the graph (px). */
export const GRAPH_HEIGHT = 120;

/** Radius of the dots (px). */
export const GRAPH_DOT_RADIUS = 4;

/** Categories marked by a colored dot on the graph. */
export const GRAPH_DOT_CLASSIFICATIONS: ReadonlySet<Classification> = new Set([
  "brilliant",
  "excellent",
  "mistake",
  "blunder",
  "miss",
]);

/**
 * White's win% of the n + 1 positions of an analysed game: the position
 * before the first move, then the position after each move.
 */
export function whiteWinPercents(moves: readonly ClassifiedMove[]): number[] {
  const first = moves[0];
  if (!first) {
    return [];
  }
  return [
    povWinPercent(first.winBefore, first.color),
    ...moves.map((move) => povWinPercent(move.winAfter, move.color)),
  ];
}

export interface Point {
  x: number;
  y: number;
}

export interface GraphDot extends Point {
  /** Position after the marked move. */
  ply: number;
  classification: Classification;
}

/**
 * Horizontal position of a ply: the initial position on the left edge,
 * the final one on the right edge.
 */
export function plyX(ply: number, lastPly: number, width: number): number {
  return lastPly === 0 ? width / 2 : (ply / lastPly) * width;
}

/** Vertical position of a White win%: 100 at the top, 0 at the bottom. */
export function winY(win: number, height: number): number {
  return (1 - win / 100) * height;
}

/** Points of the curve, one per position. */
export function graphPoints(
  wins: readonly number[],
  width: number,
  height: number,
): Point[] {
  const lastPly = wins.length - 1;
  return wins.map((win, ply) => ({
    x: plyX(ply, lastPly, width),
    y: winY(win, height),
  }));
}

/** Coordinate written in an SVG path, to the hundredth. */
const coordinate = (value: number) => String(Math.round(value * 100) / 100);

/** SVG path of White's area: from the bottom edge up to the curve. */
export function areaPath(points: readonly Point[], height: number): string {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) {
    return "";
  }
  const bottom = coordinate(height);
  return [
    `M${coordinate(first.x)},${bottom}`,
    ...points.map((p) => `L${coordinate(p.x)},${coordinate(p.y)}`),
    `L${coordinate(last.x)},${bottom}`,
    "Z",
  ].join(" ");
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/**
 * Moves marked by a dot, on the curve at the position they lead to. A dot
 * on an edge (a mate, the last move) is moved inside, to be seen whole.
 */
export function graphDots(
  moves: readonly ClassifiedMove[],
  width: number,
  height: number,
): GraphDot[] {
  const points = graphPoints(whiteWinPercents(moves), width, height);
  const r = GRAPH_DOT_RADIUS;
  return moves
    .filter((move) => GRAPH_DOT_CLASSIFICATIONS.has(move.classification))
    .map((move) => {
      const { x, y } = points[move.index + 1]!;
      return {
        x: clamp(x, r, width - r),
        y: clamp(y, r, height - r),
        ply: move.index + 1,
        classification: move.classification,
      };
    });
}

/** Ply nearest to a horizontal position, kept within the game. */
export function plyAtX(x: number, lastPly: number, width: number): number {
  if (lastPly === 0 || width <= 0) {
    return 0;
  }
  const ply = Math.round((x / width) * lastPly);
  return Math.min(lastPly, Math.max(0, ply));
}
