import { useEffect } from "react";
import { fr } from "../../i18n/fr.ts";
import {
  analysisStore,
  useAnalysisStore,
  type SummaryState,
} from "../../stores/analysisStore.ts";
import { Button } from "../common/Button.tsx";
import styles from "./CoachSummary.module.css";

const labels = fr.pages.analysis.report.summary;

// Summary of the coach at the top of the report, docs/UI.md decisions K9 to
// K15: a cached summary is shown at once, otherwise a button generates it;
// the text streams in, and a fallback text is followed by its mention.
// Leaving the tab abandons a running summary.
export function CoachSummary() {
  const summary = useAnalysisStore((state) => state.summary);

  useEffect(() => {
    const { showCachedSummary, stopSummarizing } = analysisStore.getState();
    showCachedSummary();
    return () => stopSummarizing();
  }, []);

  return (
    <CoachSummaryView
      summary={summary}
      onGenerate={() => analysisStore.getState().summarize()}
    />
  );
}

export interface CoachSummaryViewProps {
  summary: SummaryState | null;
  onGenerate(): void;
}

export function CoachSummaryView({
  summary,
  onGenerate,
}: CoachSummaryViewProps) {
  return (
    <section className={styles.summary} aria-label={labels.title}>
      <span className={styles.caption}>{labels.title}</span>
      <SummaryBody summary={summary} onGenerate={onGenerate} />
    </section>
  );
}

function SummaryBody({ summary, onGenerate }: CoachSummaryViewProps) {
  if (summary === null) {
    return (
      <div>
        <Button variant="secondary" onClick={onGenerate}>
          {labels.generate}
        </Button>
      </div>
    );
  }
  switch (summary.status) {
    case "checking":
      return null;
    case "thinking":
      return <p className={styles.muted}>{fr.coach.thinking}</p>;
    case "streaming":
    case "done":
      return (
        <>
          <p className={styles.text}>{summary.text}</p>
          {summary.notice !== null && (
            <p className={styles.muted}>
              {summary.notice === "offline"
                ? fr.coach.simplifiedOffline
                : fr.coach.simplified}
            </p>
          )}
        </>
      );
  }
}
