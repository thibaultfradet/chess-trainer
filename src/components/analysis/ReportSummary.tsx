import type { Color } from "chessops";
import type { ReactNode } from "react";
import { fr } from "../../i18n/fr.ts";
import { ClassificationIcon } from "../../icons/ClassificationIcon.tsx";
import { CLASSIFICATION_COLORS } from "../../icons/classificationColors.ts";
import type { AnalysisRecord } from "../../services/db/schema.ts";
import { Button } from "../common/Button.tsx";
import { countRows, formatAccuracy } from "./analysisFormat.ts";
import styles from "./ReportSummary.module.css";
import { reportOpening } from "./review.ts";

const labels = fr.pages.analysis.report;

export interface ReportSummaryProps {
  analysis: AnalysisRecord;
  /** Usernames of the players. */
  players: Record<Color, string>;
  /** « Indices : N · Annulations : N », games against the bot only. */
  assistance?: string | null;
  /** The summary of the coach, at the top (decision K9). */
  coachSummary?: ReactNode;
  /** The evaluation graph. */
  graph: ReactNode;
  onReview(): void;
}

// "Rapport" tab of the analysis page, docs/UI.md §4 and decisions R5 to R7,
// K9: summary of the coach, opening, accuracy tiles heading the counters table (with the hints and
// undos of a game against the bot), graph, review button.
export function ReportSummary({
  analysis,
  players,
  assistance = null,
  coachSummary = null,
  graph,
  onReview,
}: ReportSummaryProps) {
  const opening = reportOpening(analysis.moves);
  return (
    <div className={styles.report}>
      {coachSummary}
      {opening !== null && (
        <div className={styles.opening}>
          <span className={styles.caption}>{labels.opening}</span>
          <span className={styles.openingName}>{opening}</span>
        </div>
      )}
      <table className={styles.table}>
        <colgroup>
          <col />
          <col className={styles.tileColumn} />
          <col className={styles.tileColumn} />
        </colgroup>
        <thead>
          <tr>
            <td />
            <th colSpan={2} scope="colgroup" className={styles.title}>
              {labels.accuracy}
            </th>
          </tr>
          <tr>
            <td />
            {(["white", "black"] as const).map((color) => (
              <th key={color} scope="col" className={styles.tileCell}>
                <div className={`${styles.tile} ${styles[color]}`}>
                  <span className={styles.side}>{labels.colors[color]}</span>
                  <span className={styles.player}>{players[color]}</span>
                  <span className={styles.accuracy}>
                    {formatAccuracy(analysis.players[color].accuracy)}
                  </span>
                </div>
              </th>
            ))}
          </tr>
          {assistance !== null && (
            <tr>
              <td />
              <td colSpan={2} className={styles.assistance}>
                {assistance}
              </td>
            </tr>
          )}
        </thead>
        <tbody>
          {countRows(analysis).map(({ classification, white, black }) => (
            <tr key={classification}>
              <th scope="row" className={styles.category}>
                <span className={styles.categoryLabel}>
                  <ClassificationIcon classification={classification} />
                  {fr.classifications[classification]}
                </span>
              </th>
              {[white, black].map((count, index) => (
                <td
                  key={index}
                  className={count > 0 ? styles.count : styles.zero}
                  style={
                    count > 0
                      ? { color: CLASSIFICATION_COLORS[classification] }
                      : undefined
                  }
                >
                  {count}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {graph}
      <Button onClick={onReview}>{labels.review}</Button>
    </div>
  );
}
