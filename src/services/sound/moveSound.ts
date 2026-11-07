// Sound of a move, docs/UI.md §8: check > promotion > castling > capture >
// move when a move is several of these at once.
import type { Role } from "chessops";
import { castlingSide } from "chessops/chess";
import { parseLegalUci, parsePosition } from "../../domain/position.ts";

/** Sounds of the application, one file each in public/sounds/. */
export type SoundId =
  | "move"
  | "capture"
  | "check"
  | "castle"
  | "promotion"
  | "gameStart"
  | "gameEnd"
  | "refused";

export type MoveSoundId = Extract<
  SoundId,
  "move" | "capture" | "check" | "castle" | "promotion"
>;

/**
 * Sound of a legal UCI move (either castling notation) played in `fen`.
 * Throws on an invalid FEN or an illegal move.
 */
export function moveSound(fen: string, uci: string): MoveSoundId {
  const pos = parsePosition(fen);
  const move = parseLegalUci(pos, uci);
  const role: Role | undefined = pos.board.getRole(move.from);
  const castle = castlingSide(pos, move) !== undefined;
  const capture =
    !castle &&
    (pos.board.occupied.has(move.to) ||
      (role === "pawn" && move.to === pos.epSquare));
  pos.play(move);
  if (pos.isCheck()) {
    return "check";
  }
  if (move.promotion !== undefined) {
    return "promotion";
  }
  if (castle) {
    return "castle";
  }
  return capture ? "capture" : "move";
}
