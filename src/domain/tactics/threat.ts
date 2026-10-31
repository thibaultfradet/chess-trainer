// Menace ignorée, docs/COACH.md §2, pure part. A "null move" gives the turn
// to the opponent in P0; the engine then shows what the opponent threatens.
import { opposite } from "chessops";
import { makeFen } from "chessops/fen";
import { parsePosition } from "../position.ts";

/**
 * P0 with the turn given to the opponent (no en passant square), null when
 * the side to move is in check: it cannot pass.
 */
export function nullMoveFen(fen: string): string | null {
  const pos = parsePosition(fen);
  if (pos.isCheck()) {
    return null;
  }
  const setup = pos.toSetup();
  const turn = opposite(setup.turn);
  return makeFen({
    ...setup,
    turn,
    epSquare: undefined,
    fullmoves: turn === "white" ? setup.fullmoves + 1 : setup.fullmoves,
  });
}
