// Helpers of the tactics tests.
import type { Board, NormalMove } from "chessops";
import type { Chess } from "chessops/chess";
import { parseLegalUci, parsePosition } from "../position.ts";

export function boardOf(fen: string): Board {
  return parsePosition(fen).board;
}

/** Position of `fen` and the legal move `uci` in it. */
export function positionAndMove(
  fen: string,
  uci: string,
): { pos: Chess; move: NormalMove } {
  const pos = parsePosition(fen);
  return { pos, move: parseLegalUci(pos, uci) };
}
