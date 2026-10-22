// Material values and balances, docs/ANALYSIS.md §4.
import type { Board, ByRole, Color } from "chessops";
import { opposite, ROLES } from "chessops";
import { parsePosition, playUci } from "./position.ts";

/** Piece values in pawns. The king has no material value. */
export const PIECE_VALUES: Readonly<ByRole<number>> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};

/** Total material of `color` on `board`. */
export function materialCount(board: Board, color: Color): number {
  let total = 0;
  for (const role of ROLES) {
    total += board.pieces(color, role).size() * PIECE_VALUES[role];
  }
  return total;
}

/** Material of `color` minus the material of its opponent. */
export function materialBalance(board: Board, color: Color): number {
  return materialCount(board, color) - materialCount(board, opposite(color));
}

/**
 * Material balance of `color` along a sequence of UCI moves played from
 * `fen`: index 0 is the starting position, index i the position after the
 * i-th move.
 */
export function materialBalanceAlongLine(
  fen: string,
  ucis: readonly string[],
  color: Color,
): number[] {
  const pos = parsePosition(fen);
  const balances = [materialBalance(pos.board, color)];
  for (const uci of ucis) {
    playUci(pos, uci);
    balances.push(materialBalance(pos.board, color));
  }
  return balances;
}
