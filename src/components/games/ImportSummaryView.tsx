import type { ImportSummary } from "../../services/import/importGames.ts";
import { errorText, summaryText } from "./gameFormat.ts";
import styles from "./ImportModal.module.css";

/** Counts of an import and the detail of its errors. */
export function ImportSummaryView({ summary }: { summary: ImportSummary }) {
  return (
    <>
      <p className={styles.summaryText}>{summaryText(summary)}</p>
      {summary.errors.length > 0 && (
        <ul className={styles.errors}>
          {summary.errors.map((error) => (
            <li key={`${error.fileName ?? ""}#${error.index}`}>
              {errorText(error)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
