import type { ReactNode } from "react";
import { fr } from "../../i18n/fr.ts";
import type { GameAnalysisProgress } from "../../services/analysis/analyzeGame.ts";
import type { AnalysisStatus } from "../../stores/analysisStore.ts";
import { Button, ButtonLink } from "../common/Button.tsx";
import styles from "./AnalysisPanel.module.css";

const labels = fr.pages.analysis;

export interface AnalysisPanelProps {
  status: AnalysisStatus;
  progress: GameAnalysisProgress | null;
  onCancel(): void;
  onRestart(): void;
  onRetry(): void;
}

// Right panel of the analysis page until the game is analysed (decision
// R4): progress, cancellation and errors. The report replaces it then.
export function AnalysisPanel({
  status,
  progress,
  onCancel,
  onRestart,
  onRetry,
}: AnalysisPanelProps) {
  switch (status) {
    case "idle":
    case "loading":
    case "ready":
    case "done":
      return null;
    case "analysing":
      return progress && <Progress progress={progress} onCancel={onCancel} />;
    case "cancelled":
      return (
        <Notice text={labels.cancelled}>
          <Button onClick={onRestart}>{labels.restart}</Button>
        </Notice>
      );
    case "notFound":
      return (
        <Notice text={labels.notFound}>
          <ButtonLink to="/parties">{labels.backToGames}</ButtonLink>
        </Notice>
      );
    case "error":
      return (
        <Notice text={labels.failed}>
          <Button onClick={onRetry}>{labels.retry}</Button>
        </Notice>
      );
  }
}

function Progress({
  progress: { done, total },
  onCancel,
}: {
  progress: GameAnalysisProgress;
  onCancel(): void;
}) {
  const text = labels.progress(done, total);
  return (
    <div className={styles.section}>
      <p className={styles.text}>{text}</p>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={text}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div
          className={styles.fill}
          style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
        />
      </div>
      <div>
        <Button variant="secondary" onClick={onCancel}>
          {labels.cancel}
        </Button>
      </div>
    </div>
  );
}

function Notice({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className={styles.section}>
      <p className={styles.text}>{text}</p>
      <div>{children}</div>
    </div>
  );
}
