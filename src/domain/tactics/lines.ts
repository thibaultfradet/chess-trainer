// Line geometry shared by the pin, skewer and discovered attack detectors.
import type { Board, Color, Role, Square } from "chessops";
import { between, opposite, ray, squareFile, squareRank } from "chessops";

/** Whether a slider of `role` on `from` moves along the line to `to`. */
export function slidesTowards(role: Role, from: Square, to: Square): boolean {
  if (from === to || ray(from, to).isEmpty()) {
    return false;
  }
  const straight =
    squareRank(from) === squareRank(to) || squareFile(from) === squareFile(to);
  return (
    role === "queen" ||
    (role === "rook" && straight) ||
    (role === "bishop" && !straight)
  );
}

/**
 * An x-ray of a slider of `side`: it aims at the enemy piece `back` through
 * exactly one piece, the enemy piece `front`.
 */
export interface XRay {
  slider: Square;
  front: Square;
  back: Square;
}

/** Every x-ray of the sliders of `side` through one enemy piece. */
export function findXRays(board: Board, side: Color): XRay[] {
  const enemy = board[opposite(side)];
  const xrays: XRay[] = [];
  for (const slider of board[side].intersect(
    board.bishop.union(board.rook).union(board.queen),
  )) {
    const role = board.getRole(slider)!;
    for (const back of enemy) {
      if (!slidesTowards(role, slider, back)) {
        continue;
      }
      const front = between(slider, back)
        .intersect(board.occupied)
        .singleSquare();
      if (front !== undefined && enemy.has(front)) {
        xrays.push({ slider, front, back });
      }
    }
  }
  return xrays;
}
