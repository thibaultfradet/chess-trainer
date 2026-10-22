// Win probability (win%) from an engine score, docs/ANALYSIS.md §1.
// Formula of Lichess (scalachess `WinPercent.fromCentiPawns`):
// https://github.com/lichess-org/scalachess/blob/master/core/src/main/scala/eval.scala
import type { Color } from "chessops";
import type { Score } from "./types.ts";

/** Logistic multiplier, https://github.com/lichess-org/lila/pull/11148 */
export const WIN_PERCENT_MULTIPLIER = 0.00368208;

/** Centipawn scores are clamped to [-CP_CEILING, CP_CEILING] before use. */
export const CP_CEILING = 1000;

/** Win% for the side whose centipawn evaluation is `cp`. */
export function winPercentFromCp(cp: number): number {
  const clamped = Math.min(CP_CEILING, Math.max(-CP_CEILING, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-WIN_PERCENT_MULTIPLIER * clamped)) - 1);
}

/** Win% of White: a mate for White gives 100, a mate for Black gives 0. */
export function whiteWinPercent(score: Score): number {
  if (score.kind === "cp") {
    return winPercentFromCp(score.value);
  }
  if (score.value === 0) {
    throw new RangeError("A mate score of 0 has no winner");
  }
  return score.value > 0 ? 100 : 0;
}

/** Converts a win% of White to the point of view of `color`. */
export function povWinPercent(whiteWin: number, color: Color): number {
  return color === "white" ? whiteWin : 100 - whiteWin;
}

/** Win% of `color` for a score given from White's point of view. */
export function winPercentFor(score: Score, color: Color): number {
  return povWinPercent(whiteWinPercent(score), color);
}
