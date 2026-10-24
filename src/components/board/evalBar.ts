// Pure helpers of the evaluation bar, docs/UI.md §3.
import type { Color } from "chessops";
import type { Score } from "../../domain/types.ts";
import { whiteWinPercent } from "../../domain/winPercent.ts";

/** Share of the bar filled by White (0 to 1): the win% of White. */
export function evalBarWhiteShare(score: Score): number {
  return whiteWinPercent(score) / 100;
}

/** Side whose end of the bar shows the label; White when equal. */
export function evalAdvantage(score: Score): Color {
  return score.value >= 0 ? "white" : "black";
}

/** Label of the bar: `+1.3`, `-0.8`, `0.0` in pawns, `M4` for a mate. */
export function formatEvalLabel(score: Score): string {
  if (score.kind === "mate") {
    return `M${Math.abs(score.value)}`;
  }
  const pawns = Math.round(score.value / 10) / 10;
  if (pawns === 0) {
    return "0.0";
  }
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(1)}`;
}
