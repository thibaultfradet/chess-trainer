// Pure helpers of the evaluation graph, docs/UI.md §4. Positions are plies:
// 0 is the initial position, i the one after move i (index i − 1).
import type { ClassifiedMove } from "../../domain/classify.ts";
import type { Classification } from "../../domain/types.ts";
import { povWinPercent } from "../../domain/winPercent.ts";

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

export interface GraphDot {
  /** Position after the marked move. */
  ply: number;
  classification: Classification;
}

/** Moves marked by a dot, at the position they lead to. */
export function graphDots(moves: readonly ClassifiedMove[]): GraphDot[] {
  return moves
    .filter((move) => GRAPH_DOT_CLASSIFICATIONS.has(move.classification))
    .map((move) => ({
      ply: move.index + 1,
      classification: move.classification,
    }));
}

/**
 * Horizontal position of a ply: the initial position on the left edge,
 * the final one on the right edge.
 */
export function plyX(ply: number, lastPly: number, width: number): number {
  return lastPly === 0 ? width / 2 : (ply / lastPly) * width;
}

/** Ply nearest to a horizontal position, kept within the game. */
export function plyAtX(x: number, lastPly: number, width: number): number {
  if (lastPly === 0 || width <= 0) {
    return 0;
  }
  const ply = Math.round((x / width) * lastPly);
  return Math.min(lastPly, Math.max(0, ply));
}
