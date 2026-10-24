import type { Color } from "chessops";
import type { Score } from "../../domain/types.ts";
import { fr } from "../../i18n/fr.ts";
import styles from "./EvalBar.module.css";
import {
  evalAdvantage,
  evalBarWhiteShare,
  formatEvalLabel,
} from "./evalBar.ts";

export interface EvalBarProps {
  /** Score from White's point of view. */
  score: Score;
  /** Orientation of the board: the side at the bottom. */
  orientation: Color;
  /** Hides the bar but keeps its room, so the board does not move. */
  hidden?: boolean;
}

// Evaluation bar, docs/UI.md §3: the side of the bottom player is at the
// bottom; the label sits at the end of the side ahead.
export function EvalBar({ score, orientation, hidden = false }: EvalBarProps) {
  const label = formatEvalLabel(score);
  const advantage = evalAdvantage(score);
  const whiteAtBottom = orientation === "white";
  const labelAtBottom = advantage === orientation;
  const fillClass = whiteAtBottom
    ? `${styles.white} ${styles.fromBottom}`
    : `${styles.white} ${styles.fromTop}`;
  const labelClass = [
    styles.label,
    labelAtBottom ? styles.labelBottom : styles.labelTop,
    advantage === "white" ? styles.onWhite : styles.onBlack,
  ].join(" ");
  return (
    <div
      className={styles.bar}
      role="img"
      aria-label={`${fr.board.evaluation} : ${label}`}
      aria-hidden={hidden || undefined}
      style={hidden ? { visibility: "hidden" } : undefined}
    >
      <div
        className={fillClass}
        style={{ height: `${evalBarWhiteShare(score) * 100}%` }}
      />
      <span className={labelClass}>{label}</span>
    </div>
  );
}
