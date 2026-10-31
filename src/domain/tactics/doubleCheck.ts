// Échec double, docs/COACH.md §2: two pieces give check after the move.
import type { Position } from "chessops";
import { pieceAt, type DoubleCheckMotif } from "./types.ts";

/** Double check against the side to move, null otherwise. */
export function findDoubleCheck(pos: Position): DoubleCheckMotif | null {
  const { king, checkers } = pos.ctx();
  if (king === undefined || !checkers.moreThanOne()) {
    return null;
  }
  return {
    type: "doubleCheck",
    king: pieceAt(pos.board, king),
    checkers: [...checkers].map((square) => pieceAt(pos.board, square)),
  };
}
