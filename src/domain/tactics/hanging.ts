// Pièce en prise, docs/COACH.md §2: a piece attacked where the static
// exchange loses (SEE < 0): undefended, or attacked by a lesser piece.
import type { Board, Color, Square } from "chessops";
import { opposite } from "chessops";
import { seeCapture } from "../see.ts";
import { pieceAt, type HangingMotif } from "./types.ts";

/** Material `attacker` wins by capturing on `square`: > 0 when en prise. */
export function hangingLoss(
  board: Board,
  square: Square,
  attacker: Color,
): number {
  return seeCapture(board, square, attacker);
}

/** Pieces of `owner` en prise, kings excluded. */
export function findHangingPieces(board: Board, owner: Color): HangingMotif[] {
  const motifs: HangingMotif[] = [];
  for (const square of board[owner].diff(board.king)) {
    const loss = hangingLoss(board, square, opposite(owner));
    if (loss > 0) {
      motifs.push({ type: "hanging", piece: pieceAt(board, square), loss });
    }
  }
  return motifs;
}
