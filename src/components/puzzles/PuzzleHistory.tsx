import { useMemo } from "react";
import {
  ratingSeries,
  recentAttempts,
  THEME_STATS_MIN_ATTEMPTS,
  themeStats,
} from "../../domain/puzzles/history.ts";
import { displayedRating, ratingChange } from "../../domain/puzzles/rating.ts";
import { fr } from "../../i18n/fr.ts";
import { usePuzzleStore } from "../../stores/puzzleStore.ts";
import { formatDate } from "../games/gameFormat.ts";
import styles from "./PuzzleHistory.module.css";
import { formatRate, formatRating } from "./puzzleView.ts";
import { RatingGraph } from "./RatingGraph.tsx";

const labels = fr.pages.puzzles;

export interface PuzzleHistoryProps {
  /** « Rejouer » on a puzzle of the list. */
  onReplay(puzzleId: string): void;
}

// « Historique » tab of the puzzles page (docs/PUZZLES.md §4): rating and
// its curve, success rate by theme, latest puzzles.
export function PuzzleHistory({ onReplay }: PuzzleHistoryProps) {
  const attempts = usePuzzleStore((state) => state.attempts);
  const rating = usePuzzleStore((state) => state.rating);
  const series = useMemo(() => ratingSeries(attempts), [attempts]);
  const stats = useMemo(() => themeStats(attempts), [attempts]);
  const recent = useMemo(() => recentAttempts(attempts), [attempts]);

  if (attempts.length === 0) {
    return <p className={styles.muted}>{labels.history.empty}</p>;
  }

  return (
    <div className={styles.history}>
      <section className={styles.section}>
        <div className={styles.rating}>
          <span className={styles.ratingValue}>
            {formatRating(displayedRating(rating))}
          </span>
          <span className={styles.muted}>
            {labels.history.count(attempts.length)}
          </span>
        </div>
        <RatingGraph series={series} />
      </section>

      <section className={styles.section}>
        <h3 className={styles.title}>{labels.history.themes}</h3>
        <p className={styles.note}>
          {labels.history.themesNote(THEME_STATS_MIN_ATTEMPTS)}
        </p>
        {stats.length === 0 ? (
          <p className={styles.muted}>{labels.history.noThemes}</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{labels.history.columns.theme}</th>
                <th scope="col" className={styles.number}>
                  {labels.history.columns.attempts}
                </th>
                <th scope="col" className={styles.number}>
                  {labels.history.columns.rate}
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.map((stat) => (
                <tr key={stat.theme}>
                  <td>{labels.themes[stat.theme]}</td>
                  <td className={styles.number}>{stat.attempts}</td>
                  <td className={styles.number}>{formatRate(stat.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className={styles.section}>
        <h3 className={styles.title}>{labels.history.recent}</h3>
        <ul className={styles.list}>
          {recent.map((attempt) => {
            const change = ratingChange(
              attempt.ratingBefore,
              attempt.ratingAfter,
            );
            return (
              <li key={attempt.id ?? attempt.playedAt} className={styles.item}>
                <span
                  className={attempt.success ? styles.success : styles.failure}
                  role="img"
                  aria-label={
                    attempt.success
                      ? labels.history.success
                      : labels.history.failure
                  }
                >
                  {attempt.success ? "✓" : "✗"}
                </span>
                <span className={styles.date}>
                  {formatDate(attempt.playedAt)}
                </span>
                <span className={styles.number}>{attempt.puzzleRating}</span>
                <span
                  className={`${styles.number} ${change >= 0 ? styles.gain : styles.loss}`}
                >
                  {labels.ratingChange(change)}
                </span>
                <button
                  type="button"
                  className={styles.replay}
                  onClick={() => onReplay(attempt.puzzleId)}
                >
                  {labels.history.replay}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
