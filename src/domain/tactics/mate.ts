// Mat imminent, docs/COACH.md §2: the engine announces a mate in N ≤ 5,
// for or against the player. Mat du couloir: the mated king is on the first
// or eighth rank, without escape square because of its own pawns.
import type { Position } from "chessops";
import { squareFile, squareRank } from "chessops";
import { squareFromCoords } from "chessops/util";
import { parsePosition, playUci } from "../position.ts";
import type { EngineLine } from "../types.ts";
import type { ImminentMateMotif } from "./types.ts";

/** Longest announced mate reported, in moves. */
export const IMMINENT_MATE_MAX_MOVES = 5;

/**
 * Back-rank mate: checkmate, the king on the first or eighth rank, and
 * every square in front of it (towards the centre) taken by its own pawns.
 */
export function isBackRankMate(pos: Position): boolean {
  if (!pos.isCheckmate()) {
    return false;
  }
  const king = pos.board.kingOf(pos.turn);
  if (king === undefined) {
    return false;
  }
  const rank = squareRank(king);
  if (rank !== 0 && rank !== 7) {
    return false;
  }
  const front = rank === 0 ? 1 : 6;
  const ownPawns = pos.board.pieces(pos.turn, "pawn");
  for (let file = squareFile(king) - 1; file <= squareFile(king) + 1; file++) {
    const square = squareFromCoords(file, front);
    if (square !== undefined && !ownPawns.has(square)) {
      return false;
    }
  }
  return true;
}

/**
 * Mate announced by the best engine line of `fen` in at most 5 moves, null
 * otherwise. `backRank` is set when the line ends with a back-rank mate.
 */
export function findImminentMate(
  fen: string,
  line: EngineLine | undefined,
): ImminentMateMotif | null {
  if (
    !line ||
    line.score.kind !== "mate" ||
    Math.abs(line.score.value) > IMMINENT_MATE_MAX_MOVES
  ) {
    return null;
  }
  const pos = parsePosition(fen);
  try {
    for (const uci of line.pv) {
      playUci(pos, uci);
    }
  } catch {
    // An illegal move ends the line: no mating position to look at.
  }
  return {
    type: "imminentMate",
    winner: line.score.value > 0 ? "white" : "black",
    moves: Math.abs(line.score.value),
    backRank: isBackRankMate(pos),
  };
}
