// Surcharge, docs/COACH.md §2: a defender alone protects at least 2
// attacked pieces.
import type { Board, Color, Square } from "chessops";
import { opposite } from "chessops";
import { attackersTo } from "../see.ts";
import { pieceAt, type OverloadMotif } from "./types.ts";

/** Minimum number of attacked pieces a defender protects alone. */
export const OVERLOAD_MIN_PIECES = 2;

/**
 * Overloaded defenders of the opponent of `side`: each is the only
 * defender of at least 2 pieces (kings excluded) attacked by `side`.
 */
export function findOverloads(board: Board, side: Color): OverloadMotif[] {
  const defender = opposite(side);
  const protectedBy = new Map<Square, Square[]>();
  for (const square of board[defender].diff(board.king)) {
    if (attackersTo(board, square, side, board.occupied).isEmpty()) {
      continue;
    }
    const only = attackersTo(
      board,
      square,
      defender,
      board.occupied,
    ).singleSquare();
    if (only !== undefined) {
      protectedBy.set(only, [...(protectedBy.get(only) ?? []), square]);
    }
  }
  const motifs: OverloadMotif[] = [];
  for (const [square, defended] of protectedBy) {
    if (defended.length >= OVERLOAD_MIN_PIECES) {
      motifs.push({
        type: "overload",
        defender: pieceAt(board, square),
        defended: defended.map((s) => pieceAt(board, s)),
      });
    }
  }
  return motifs;
}
