import type { Classification } from "../../domain/types.ts";
import { fr } from "../../i18n/fr.ts";
import { ClassificationIcon } from "../../icons/ClassificationIcon.tsx";
import { isCoached } from "../../services/coach/prompt.ts";
import type { Preview } from "../../stores/analysisStore.ts";
import { Button } from "../common/Button.tsx";
import { CoachText } from "./CoachText.tsx";
import styles from "./MoveCard.module.css";
import {
  isRetryable,
  movePhrase,
  type GameMove,
  type LineMove,
} from "./review.ts";

const labels = fr.pages.analysis.card;

export interface MoveCardProps {
  /** Current move, null on the initial position. */
  move: GameMove | null;
  classification: Classification | null;
  /** Opening of the position after the move, for a Book move. */
  opening: string | null;
  /** Principal variation from the position before the move. */
  line: readonly LineMove[];
  preview: Preview | null;
  onPreviewLine(index: number): void;
  onBackToGame(): void;
  onRetry(): void;
  onShowBest(): void;
}

// Card of the current move, docs/UI.md §4 and decisions R9 to R12, K1: icon
// and sentence, coach text, clickable principal variation, retry buttons.
export function MoveCard({
  move,
  classification,
  opening,
  line,
  preview,
  onPreviewLine,
  onBackToGame,
  onRetry,
  onShowBest,
}: MoveCardProps) {
  if (!move || !classification) {
    return (
      <div className={styles.card}>
        <p className={styles.title}>{labels.start}</p>
      </div>
    );
  }
  const highlighted =
    preview?.kind === "line"
      ? preview.index
      : preview?.kind === "best"
        ? 0
        : null;
  return (
    <div className={styles.card}>
      <p className={styles.title}>
        <ClassificationIcon classification={classification} />
        {movePhrase(classification, move.san, opening)}
      </p>
      {isCoached(classification) && <CoachText ply={move.ply} />}
      {line.length > 0 && (
        <p className={styles.line}>
          <span className={styles.lineLabel}>{labels.line}</span>
          {line.map((lineMove) => (
            <span key={lineMove.index} className={styles.lineMove}>
              {lineMove.number !== null && (
                <span className={styles.number}>{lineMove.number}</span>
              )}
              <button
                type="button"
                className={
                  lineMove.index === highlighted
                    ? `${styles.san} ${styles.highlighted}`
                    : styles.san
                }
                aria-pressed={lineMove.index === highlighted}
                onClick={() => onPreviewLine(lineMove.index)}
              >
                {lineMove.san}
              </button>
            </span>
          ))}
        </p>
      )}
      {preview !== null && (
        <div>
          <Button variant="secondary" onClick={onBackToGame}>
            {labels.backToGame}
          </Button>
        </div>
      )}
      {isRetryable(classification) && (
        <div className={styles.actions}>
          <Button onClick={onRetry}>{fr.pages.analysis.retry}</Button>
          <Button variant="secondary" onClick={onShowBest}>
            {labels.showBest}
          </Button>
        </div>
      )}
    </div>
  );
}
