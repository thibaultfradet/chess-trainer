// Menace de promotion, docs/COACH.md §2: a pawn on the seventh rank (second
// rank for Black) with its promotion square free, or an enemy piece to
// capture on the last rank.
import type { Board, Color } from "chessops";
import { makeSquare, opposite, pawnAttacks, squareRank } from "chessops";
import { pieceAt, type PromotionThreatMotif } from "./types.ts";

/** Promotion threats of the pawns of `side`. */
export function findPromotionThreats(
  board: Board,
  side: Color,
): PromotionThreatMotif[] {
  const seventh = side === "white" ? 6 : 1;
  const step = side === "white" ? 8 : -8;
  const targets = board[opposite(side)].diff(board.king);
  const motifs: PromotionThreatMotif[] = [];
  for (const pawn of board.pieces(side, "pawn")) {
    if (squareRank(pawn) !== seventh) {
      continue;
    }
    const squares = pawnAttacks(side, pawn).intersect(targets);
    const push = pawn + step;
    const all = board.occupied.has(push) ? squares : squares.with(push);
    if (all.nonEmpty()) {
      motifs.push({
        type: "promotionThreat",
        pawn: pieceAt(board, pawn),
        squares: [...all].map(makeSquare),
      });
    }
  }
  return motifs;
}
