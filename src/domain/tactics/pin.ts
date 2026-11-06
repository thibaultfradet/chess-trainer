// Clouage, docs/COACH.md §2: a slider aims, through a single enemy piece,
// at the king (absolute pin) or at a piece worth more than the pinned one
// (relative pin).
import type { Board, Color } from "chessops";
import { findXRays } from "./lines.ts";
import { pieceAt, tacticalValue, type PinMotif } from "./types.ts";

/** Pins made by the sliders of `side`. */
export function findPins(board: Board, side: Color): PinMotif[] {
  const motifs: PinMotif[] = [];
  for (const { slider, front, back } of findXRays(board, side)) {
    const pinned = board.getRole(front)!;
    const target = board.getRole(back)!;
    if (pinned === "king") {
      continue;
    }
    if (target === "king" || tacticalValue(target) > tacticalValue(pinned)) {
      motifs.push({
        type: "pin",
        kind: target === "king" ? "absolute" : "relative",
        pinner: pieceAt(board, slider),
        pinned: pieceAt(board, front),
        target: pieceAt(board, back),
      });
    }
  }
  return motifs;
}
