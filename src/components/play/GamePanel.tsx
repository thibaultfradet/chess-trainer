import { fr } from "../../i18n/fr.ts";
import {
  canHint,
  canUndo,
  playStore,
  usePlayStore,
} from "../../stores/playStore.ts";
import { Button } from "../common/Button.tsx";
import styles from "./GamePanel.module.css";
import { PlayIcon } from "./PlayIcon.tsx";
import { PlayMoveList } from "./PlayMoveList.tsx";
import { causeText, resultTitle } from "./playView.ts";
import { ResultActions } from "./ResultActions.tsx";

const labels = fr.pages.play;

export interface GamePanelProps {
  /** « Abandonner »: asks for a confirmation first. */
  onResign(): void;
}

// Right panel during and after a game, docs/UI.md §6 and decisions J4, J10,
// B9: moves, result or engine error, then the actions.
export function GamePanel({ onResign }: GamePanelProps) {
  const status = usePlayStore((state) => state.status);
  const moves = usePlayStore((state) => state.moves);
  const end = usePlayStore((state) => state.end);
  const userColor = usePlayStore((state) => state.game?.userColor);
  const hintsUsed = usePlayStore((state) => state.hintsUsed);
  const hintEnabled = usePlayStore(canHint);
  const undoEnabled = usePlayStore(canUndo);
  const evalVisible = usePlayStore((state) => state.evalVisible);
  const { hint, undo, toggleEval, flip, newGame } = playStore.getState();
  const evalLabel = evalVisible ? labels.hideEval : labels.showEval;

  return (
    <div className={styles.game}>
      <div className={styles.list}>
        <PlayMoveList moves={moves} />
      </div>
      {status === "over" && end && userColor && (
        <div className={styles.notice}>
          <div>
            <p className={styles.outcome}>{resultTitle(end, userColor)}</p>
            <p className={styles.cause}>{causeText(end)}</p>
          </div>
          <ResultActions className={styles.stack} />
        </div>
      )}
      {status === "aborted" && (
        <div className={styles.notice}>
          <p className={styles.error} role="alert">
            {labels.engineError}
          </p>
          <Button variant="secondary" onClick={newGame}>
            {labels.newGame}
          </Button>
        </div>
      )}
      <div className={styles.actions}>
        {status === "playing" && (
          <div className={styles.row}>
            <Button
              variant="secondary"
              className={styles.grow}
              disabled={!hintEnabled}
              onClick={hint}
            >
              {labels.hint(hintsUsed)}
            </Button>
            <Button
              variant="secondary"
              className={styles.grow}
              disabled={!undoEnabled}
              onClick={undo}
            >
              {labels.undo}
            </Button>
          </div>
        )}
        <div className={styles.row}>
          {status === "playing" && (
            <Button variant="secondary" onClick={onResign}>
              {labels.resign}
            </Button>
          )}
          <div className={styles.icons}>
            <button
              type="button"
              className={styles.iconButton}
              title={evalLabel}
              aria-label={evalLabel}
              aria-pressed={evalVisible}
              onClick={toggleEval}
            >
              <PlayIcon name={evalVisible ? "eyeOff" : "eye"} />
            </button>
            <button
              type="button"
              className={styles.iconButton}
              title={labels.flip}
              aria-label={labels.flip}
              onClick={flip}
            >
              <PlayIcon name="flip" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
