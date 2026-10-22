// FEN helpers shared by the domain modules.
import type { NormalMove, Position } from "chessops";
import { isNormal, parseUci } from "chessops";
import { Chess, normalizeMove } from "chessops/chess";
import { makeFen, parseFen } from "chessops/fen";

/** Parses a FEN into a chessops position. Throws on an invalid FEN. */
export function parsePosition(fen: string): Chess {
  return Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
}

/**
 * EPD of a position: FEN without move counters, en passant square only if an
 * en passant capture is legal (same convention as lichess chess-openings).
 */
export function positionEpd(pos: Chess): string {
  return makeFen(pos.toSetup(), { epd: true });
}

/** Normalized EPD of a FEN. Throws on an invalid FEN. */
export function fenToEpd(fen: string): string {
  return positionEpd(parsePosition(fen));
}

/**
 * Parses a UCI move and checks that it is legal in `pos`. Accepts both
 * castling notations (`e1g1` and `e1h1`) and returns the chessops form
 * (king to rook). Throws on an invalid or illegal move.
 */
export function parseLegalUci(pos: Position, uci: string): NormalMove {
  const parsed = parseUci(uci);
  if (!parsed || !isNormal(parsed)) {
    throw new Error(`Invalid UCI move: ${uci}`);
  }
  const move = normalizeMove(pos, parsed);
  if (!isNormal(move) || !pos.isLegal(move)) {
    throw new Error(`Illegal move: ${uci}`);
  }
  return move;
}

/** Plays a UCI move on `pos` (mutated). Throws on an illegal move. */
export function playUci(pos: Position, uci: string): void {
  pos.play(parseLegalUci(pos, uci));
}
