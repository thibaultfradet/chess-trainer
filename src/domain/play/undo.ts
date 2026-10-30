// « Annuler le coup », docs/BOT.md §2: takes back the user's last move and
// the bot's answer, or only the user's move while the bot is thinking.
import type { Color } from "chessops";

/**
 * Number of half-moves to take back, given the side to move and the number
 * of moves played. 0 when the user has not moved yet: nothing to undo.
 */
export function undoPlies(
  turn: Color,
  userColor: Color,
  movesPlayed: number,
): number {
  // The user is to move: the last move is the bot's answer.
  const plies = turn === userColor ? 2 : 1;
  return movesPlayed >= plies ? plies : 0;
}
