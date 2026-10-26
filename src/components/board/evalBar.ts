// Pure helpers of the evaluation bar, docs/UI.md §3.
import type { Color } from "chessops";
import { opposite } from "chessops";
import { parsePosition } from "../../domain/position.ts";
import type { Score } from "../../domain/types.ts";
import { whiteWinPercent } from "../../domain/winPercent.ts";
import { fr } from "../../i18n/fr.ts";

/** Result of a finished game: the winner, or a draw (stalemate). */
export type GameOutcome = Color | "draw";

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

/** Outcome of a checkmate or stalemate position, null otherwise. */
export function positionOutcome(fen: string): GameOutcome | null {
  const pos = parsePosition(fen);
  if (pos.isCheckmate()) {
    return opposite(pos.turn);
  }
  return pos.isStalemate() ? "draw" : null;
}

export interface EvalBarDisplay {
  /** Share of the bar filled by White (0 to 1). */
  whiteShare: number;
  label: string;
  /** Side whose end of the bar shows the label. */
  advantage: Color;
}

/**
 * What the bar shows: the score, or the result of a finished game (decision
 * R17): full for the winner with `1-0` or `0-1`, half with `½-½`.
 */
export function evalBarDisplay(
  score: Score,
  outcome: GameOutcome | null = null,
): EvalBarDisplay {
  if (outcome !== null) {
    return {
      whiteShare: { white: 1, black: 0, draw: 0.5 }[outcome],
      label: fr.board.outcomes[outcome],
      advantage: outcome === "black" ? "black" : "white",
    };
  }
  return {
    whiteShare: evalBarWhiteShare(score),
    label: formatEvalLabel(score),
    advantage: evalAdvantage(score),
  };
}
