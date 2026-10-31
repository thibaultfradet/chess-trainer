// Enfilade, docs/COACH.md §2: same alignment as a pin, but the front piece
// is worth more than the enemy piece behind it, or is the king in check.
import type { Board, Color } from "chessops";
import { findXRays } from "./lines.ts";
import { pieceAt, tacticalValue, type SkewerMotif } from "./types.ts";

/** Skewers made by the sliders of `side`. */
export function findSkewers(board: Board, side: Color): SkewerMotif[] {
  const motifs: SkewerMotif[] = [];
  for (const { slider, front, back } of findXRays(board, side)) {
    const frontRole = board.getRole(front)!;
    const backRole = board.getRole(back)!;
    if (
      frontRole === "king" ||
      tacticalValue(frontRole) > tacticalValue(backRole)
    ) {
      motifs.push({
        type: "skewer",
        attacker: pieceAt(board, slider),
        front: pieceAt(board, front),
        back: pieceAt(board, back),
      });
    }
  }
  return motifs;
}
