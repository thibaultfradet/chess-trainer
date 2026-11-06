// Pièce non défendue, docs/COACH.md §2: a piece, pawns and king excluded,
// defended by no piece, whether attacked or not. It is only reported when
// it becomes the target of another motif (see `findMoveMotifs`).
import type { Board, Color } from "chessops";
import { attackersTo } from "../see.ts";
import { pieceAt, type UndefendedMotif } from "./types.ts";

/** Pieces of `owner` (pawns and king excluded) that no piece defends. */
export function findUndefendedPieces(
  board: Board,
  owner: Color,
): UndefendedMotif[] {
  const motifs: UndefendedMotif[] = [];
  for (const square of board[owner].diff(board.pawn).diff(board.king)) {
    if (attackersTo(board, square, owner, board.occupied).isEmpty()) {
      motifs.push({ type: "undefended", piece: pieceAt(board, square) });
    }
  }
  return motifs;
}
