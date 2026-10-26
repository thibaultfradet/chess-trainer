// French algebraic notation (docs/UI.md decision R2): R, D, T, F, C.
import type { Color } from "chessops";
import { fr } from "./fr.ts";

type PieceLetter = keyof typeof fr.notation;

/** Upper-case letters of a SAN are piece letters (files are lower case). */
const PIECE_LETTERS = /[KQRBN]/g;

/**
 * French SAN of a standard SAN: `Nf3` → `Cf3`, `exd8=Q+` → `exd8=D+`.
 * Castling (`O-O`) and squares are unchanged.
 */
export function frenchSan(san: string): string {
  return san.replace(
    PIECE_LETTERS,
    (letter) => fr.notation[letter as PieceLetter],
  );
}

/** Number written before a move: `12.` for White, `12…` for Black. */
export function moveNumber(fullmoves: number, color: Color): string {
  return `${fullmoves}${color === "white" ? "." : "…"}`;
}

/** A move with its number: `12. Cf3` or `12… Cf6`. */
export function moveLabel(
  fullmoves: number,
  color: Color,
  san: string,
): string {
  return `${moveNumber(fullmoves, color)} ${san}`;
}
