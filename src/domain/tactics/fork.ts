// Fourchette, docs/COACH.md §2: a piece attacks at least 2 profitable
// targets: the king, a piece worth more than the attacker, or a piece en
// prise. Pawns, knights and every other piece can fork.
import type { Board, Color, Square } from "chessops";
import { attacks, opposite } from "chessops";
import { hangingLoss } from "./hanging.ts";
import {
  pieceAt,
  tacticalValue,
  type ForkMotif,
  type PieceRef,
} from "./types.ts";

/** Minimum number of profitable targets of a fork. */
export const FORK_MIN_TARGETS = 2;

/**
 * Whether the piece of `side` on `from` gains something by attacking the
 * enemy piece on `target`: the king, a piece worth more, or a piece en prise.
 */
export function isProfitableTarget(
  board: Board,
  from: Square,
  target: Square,
  side: Color,
): boolean {
  const attacker = board.getRole(from);
  const victim = board.getRole(target);
  if (!attacker || !victim) {
    return false;
  }
  return (
    victim === "king" ||
    tacticalValue(victim) > tacticalValue(attacker) ||
    hangingLoss(board, target, side) > 0
  );
}

/** Forks of the pieces of `side`. */
export function findForks(board: Board, side: Color): ForkMotif[] {
  const motifs: ForkMotif[] = [];
  for (const from of board[side]) {
    const piece = board.get(from)!;
    const targets: PieceRef[] = [];
    const attacked = attacks(piece, from, board.occupied).intersect(
      board[opposite(side)],
    );
    for (const target of attacked) {
      if (isProfitableTarget(board, from, target, side)) {
        targets.push(pieceAt(board, target));
      }
    }
    if (targets.length >= FORK_MIN_TARGETS) {
      motifs.push({ type: "fork", attacker: pieceAt(board, from), targets });
    }
  }
  return motifs;
}
