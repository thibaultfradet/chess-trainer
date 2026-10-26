import type { ReactNode } from "react";
import { fr } from "../../i18n/fr.ts";
import type { GameAnalysisProgress } from "../../services/analysis/analyzeGame.ts";
import type { AnalysisRecord } from "../../services/db/schema.ts";
import type { AnalysisStatus } from "../../stores/analysisStore.ts";
import { Button, ButtonLink } from "../common/Button.tsx";
import styles from "./AnalysisPanel.module.css";
import { rawSummaryLines } from "./analysisFormat.ts";

const labels = fr.pages.analysis;

export interface AnalysisPanelProps {
  status: AnalysisStatus;
  progress: GameAnalysisProgress | null;
  analysis: AnalysisRecord | null;
  onCancel(): void;
  onRestart(): void;
  onRetry(): void;
}

// Right panel of the analysis page while the report (ticket 2.3) is not
// there: progress, cancellation, errors and a raw text summary.
export function AnalysisPanel({
  status,
  progress,
  analysis,
  onCancel,
  onRestart,
  onRetry,
}: AnalysisPanelProps) {
  switch (status) {
    case "idle":
    case "loading":
    case "ready":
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
    case "done":
      return analysis && <RawSummary analysis={analysis} />;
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

function RawSummary({ analysis }: { analysis: AnalysisRecord }) {
  return (
    <div className={styles.section}>
      {rawSummaryLines(analysis).map((line) => (
        <p key={line} className={styles.text}>
          {line}
        </p>
      ))}
    </div>
  );
}
