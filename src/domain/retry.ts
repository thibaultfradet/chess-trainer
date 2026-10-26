// Retry mode of the analysis page, docs/UI.md §4: the player tries another
// move in the position before a reviewed move.
import type { Color } from "chessops";
import { LOSS_THRESHOLDS, positionWhiteWinPercent } from "./classify.ts";
import { parsePosition } from "./position.ts";
import type { EngineLine } from "./types.ts";
import { povWinPercent } from "./winPercent.ts";

/** An attempt is accepted if it loses at most this much win%: Very good. */
export const RETRY_MAX_LOSS = LOSS_THRESHOLDS.veryGood;

/**
 * Mover's win% after an attempted move: from the rules when it ends the
 * game (checkmate, stalemate), otherwise from the best line of the
 * position after it.
 */
export function retryWinAfter(
  fenAfter: string,
  bestLineAfter: EngineLine | null | undefined,
  mover: Color,
): number {
  return povWinPercent(
    positionWhiteWinPercent(parsePosition(fenAfter), bestLineAfter),
    mover,
  );
}

/**
 * Whether an attempt is accepted: `loss = max(0, winBefore − winAfter)`
 * (docs/ANALYSIS.md §1) is at most `RETRY_MAX_LOSS`. `winBefore` is the
 * mover's win% before the reviewed move, from its best engine line.
 */
export function isRetryAccepted(winBefore: number, winAfter: number): boolean {
  return Math.max(0, winBefore - winAfter) <= RETRY_MAX_LOSS;
}
