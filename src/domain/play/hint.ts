// Two-step hint, docs/BOT.md §3: the first click shows the square of the
// piece to move, the second one the move itself. A new move resets it.
import type { SquareName } from "chessops";
import { parseUci } from "chessops";
import { makeSquare } from "chessops/util";

/** 0: no hint shown, 1: square of the piece to move, 2: the move. */
export type HintStep = 0 | 1 | 2;

/** Step after a click on « Indice »; the move stays shown after step 2. */
export function nextHintStep(step: HintStep): HintStep {
  return step === 0 ? 1 : 2;
}

/** Squares of a UCI move, as the engine writes it (castling `e1g1`). */
export function moveSquares(uci: string): { from: SquareName; to: SquareName } {
  const move = parseUci(uci);
  if (!move || !("from" in move)) {
    throw new Error(`Invalid UCI move: ${uci}`);
  }
  return { from: makeSquare(move.from), to: makeSquare(move.to) };
}
