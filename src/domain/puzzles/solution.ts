// Course of a puzzle (docs/PUZZLES.md §2). The lichess FEN is the position
// before the opponent's move: the opponent plays `moves[0]`, then the
// solver plays the odd moves of the line and the opponent answers with the
// even ones.
import type { Color } from "chessops";
import { opposite } from "chessops";
import { makeFen } from "chessops/fen";
import { parsePosition, playUci } from "../position.ts";
import { isSameMove } from "../retry.ts";
import type { Puzzle } from "./dataset.ts";

/** Positions of the line: `fens[i]` is the position after `i` moves. */
export function puzzlePositions(
  puzzle: Pick<Puzzle, "fen" | "moves">,
): string[] {
  const pos = parsePosition(puzzle.fen);
  const fens = [makeFen(pos.toSetup())];
  for (const move of puzzle.moves) {
    playUci(pos, move);
    fens.push(makeFen(pos.toSetup()));
  }
  return fens;
}

/** Color of the solver: the side that does not play the first move. */
export function solverColor(puzzle: Pick<Puzzle, "fen">): Color {
  return opposite(parsePosition(puzzle.fen).turn);
}

/** Whether the move of index `ply` in the line is the solver's. */
export function isSolverPly(ply: number): boolean {
  return ply % 2 === 1;
}

/** FEN after a legal UCI move. Throws on an illegal move. */
export function fenAfterMove(fen: string, uci: string): string {
  const pos = parsePosition(fen);
  playUci(pos, uci);
  return makeFen(pos.toSetup());
}

/**
 * Whether the solver's move is accepted (decision PB10): the move of the
 * solution, whatever the castling notation, or any move that checkmates,
 * as on lichess.
 */
export function isAcceptedMove(
  fen: string,
  uci: string,
  expected: string,
): boolean {
  if (isSameMove(fen, uci, expected)) {
    return true;
  }
  try {
    return parsePosition(fenAfterMove(fen, uci)).isCheckmate();
  } catch {
    return false;
  }
}
