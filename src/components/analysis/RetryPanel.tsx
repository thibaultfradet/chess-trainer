import type { Color } from "chessops";
import { fr } from "../../i18n/fr.ts";
import type { RetryStatus } from "../../stores/analysisStore.ts";
import { Button } from "../common/Button.tsx";
import styles from "./MoveCard.module.css";

const labels = fr.pages.analysis.retryMode;

export interface RetryPanelProps {
  status: RetryStatus;
  /** Side looking for a better move. */
  color: Color;
  onShowSolution(): void;
  onQuit(): void;
}

function message(status: RetryStatus, color: Color): string {
  switch (status) {
    case "waiting":
      return labels.prompt(color);
    case "evaluating":
      return labels.evaluating;
    case "accepted":
      return labels.accepted;
    case "rejected":
      return labels.rejected;
  }
}

// Card of the retry mode, docs/UI.md §4 and decision R16.
export function RetryPanel({
  status,
  color,
  onShowSolution,
  onQuit,
}: RetryPanelProps) {
  return (
    <div className={styles.card}>
      <p className={styles.title} role="status">
        {message(status, color)}
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onShowSolution}>
          {labels.showSolution}
        </Button>
        <Button variant="secondary" onClick={onQuit}>
          {labels.quit}
        </Button>
      </div>
    </div>
  );
}
