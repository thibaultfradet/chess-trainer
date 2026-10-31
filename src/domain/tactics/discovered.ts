// Attaque à la découverte, docs/COACH.md §2: the move takes away a piece
// that masked a line of an allied slider; the unmasked line hits a
// profitable target (see `isProfitableTarget`). Échec à la découverte when
// the target is the king.
import type { NormalMove, Position } from "chessops";
import { between, opposite } from "chessops";
import { castlingSide } from "chessops/chess";
import { isProfitableTarget } from "./fork.ts";
import { slidesTowards } from "./lines.ts";
import { pieceAt, type DiscoveredAttackMotif } from "./types.ts";

/**
 * Discovered attacks of a legal move played in `before`. Castling is left
 * out: the king leaves an edge square, so no line runs through it from an
 * allied slider to an enemy piece.
 */
export function findDiscoveredAttacks(
  before: Position,
  move: NormalMove,
): DiscoveredAttackMotif[] {
  if (castlingSide(before, move)) {
    return [];
  }
  const side = before.turn;
  const after = before.clone();
  after.play(move);
  const board = after.board;
  const motifs: DiscoveredAttackMotif[] = [];
  const sliders = board[side]
    .intersect(board.bishop.union(board.rook).union(board.queen))
    .without(move.to);
  for (const slider of sliders) {
    const role = board.getRole(slider)!;
    for (const target of board[opposite(side)]) {
      const line = between(slider, target);
      if (
        line.has(move.from) &&
        slidesTowards(role, slider, target) &&
        !line.intersects(board.occupied) &&
        isProfitableTarget(board, slider, target, side)
      ) {
        motifs.push({
          type: "discoveredAttack",
          check: board.getRole(target) === "king",
          moved: pieceAt(board, move.to),
          attacker: pieceAt(board, slider),
          target: pieceAt(board, target),
        });
      }
    }
  }
  return motifs;
}
