// End of a game against the bot, docs/BOT.md §2: checkmate, stalemate,
// threefold repetition, fifty-move rule, insufficient material, resignation
// and time.
import type { Color } from "chessops";
import { opposite } from "chessops";
import type { Chess } from "chessops/chess";
import { parsePosition, positionEpd } from "../position.ts";

export type EndCause =
  | "checkmate"
  | "stalemate"
  | "repetition"
  | "fiftyMoves"
  | "insufficientMaterial"
  | "resignation"
  | "timeout";

export interface GameEnd {
  /** Null for a draw. */
  winner: Color | null;
  cause: EndCause;
}

/** Occurrences of a position that end the game in a draw. */
export const REPETITION_COUNT = 3;

/** Half-moves without capture or pawn move that end the game in a draw. */
export const FIFTY_MOVES_HALFMOVES = 100;

/**
 * End reached by the last position of a game, null if the game goes on.
 * `fens` holds every position from the initial one; positions are equal
 * when their pieces, side to move, castling rights and legal en passant
 * square are.
 */
export function positionEnd(fens: readonly string[]): GameEnd | null {
  const last = fens.at(-1);
  if (last === undefined) {
    return null;
  }
  const pos = parsePosition(last);
  if (pos.isCheckmate()) {
    return { winner: opposite(pos.turn), cause: "checkmate" };
  }
  if (pos.isStalemate()) {
    return { winner: null, cause: "stalemate" };
  }
  if (pos.isInsufficientMaterial()) {
    return { winner: null, cause: "insufficientMaterial" };
  }
  if (repetitions(fens, positionEpd(pos)) >= REPETITION_COUNT) {
    return { winner: null, cause: "repetition" };
  }
  if (pos.halfmoves >= FIFTY_MOVES_HALFMOVES) {
    return { winner: null, cause: "fiftyMoves" };
  }
  return null;
}

function repetitions(fens: readonly string[], epd: string): number {
  return fens.filter((fen) => positionEpd(parsePosition(fen)) === epd).length;
}

/**
 * End when `flagged` runs out of time: a loss, or a draw if the opponent
 * does not have the material to checkmate.
 */
export function timeoutEnd(pos: Chess, flagged: Color): GameEnd {
  const opponent = opposite(flagged);
  return {
    winner: pos.hasInsufficientMaterial(opponent) ? null : opponent,
    cause: "timeout",
  };
}

export function resignationEnd(resigning: Color): GameEnd {
  return { winner: opposite(resigning), cause: "resignation" };
}

/** PGN result of an ended game. */
export function endResult(end: GameEnd): "1-0" | "0-1" | "1/2-1/2" {
  if (end.winner === null) {
    return "1/2-1/2";
  }
  return end.winner === "white" ? "1-0" : "0-1";
}
