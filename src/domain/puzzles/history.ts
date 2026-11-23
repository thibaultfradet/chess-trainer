// History of the puzzles (docs/PUZZLES.md §4, « Historique » tab): rating
// curve, success rate by theme, latest attempts.
import type { PuzzleTheme } from "./themes.ts";

/** What the history needs to know about an attempt. */
export interface AttemptSummary {
  puzzleId: string;
  playedAt: number;
  success: boolean;
  puzzleRating: number;
  themes: readonly PuzzleTheme[];
  ratingBefore: { rating: number };
  ratingAfter: { rating: number };
}

/** Themes shown from this many attempts. */
export const THEME_STATS_MIN_ATTEMPTS = 5;

/** Latest attempts listed. */
export const RECENT_ATTEMPTS = 50;

export interface ThemeStat {
  theme: PuzzleTheme;
  attempts: number;
  successes: number;
  /** From 0 to 1. */
  rate: number;
}

/**
 * Success rate of each theme with at least `minAttempts` attempts, weakest
 * first (then the most attempted, then the theme name).
 */
export function themeStats(
  attempts: readonly AttemptSummary[],
  minAttempts: number = THEME_STATS_MIN_ATTEMPTS,
): ThemeStat[] {
  const counts = new Map<
    PuzzleTheme,
    { attempts: number; successes: number }
  >();
  for (const attempt of attempts) {
    for (const theme of attempt.themes) {
      const count = counts.get(theme) ?? { attempts: 0, successes: 0 };
      count.attempts++;
      if (attempt.success) {
        count.successes++;
      }
      counts.set(theme, count);
    }
  }
  return [...counts]
    .filter(([, count]) => count.attempts >= minAttempts)
    .map(([theme, count]) => ({
      theme,
      ...count,
      rate: count.successes / count.attempts,
    }))
    .sort(
      (a, b) =>
        a.rate - b.rate ||
        b.attempts - a.attempts ||
        a.theme.localeCompare(b.theme),
    );
}

/**
 * Points of the rating curve, oldest first: the rating before the first
 * attempt, then after each one. Empty without any attempt.
 */
export function ratingSeries(attempts: readonly AttemptSummary[]): number[] {
  const first = attempts[0];
  if (first === undefined) {
    return [];
  }
  return [
    first.ratingBefore.rating,
    ...attempts.map((attempt) => attempt.ratingAfter.rating),
  ];
}

/** Latest attempts, most recent first. */
export function recentAttempts<T extends AttemptSummary>(
  attempts: readonly T[],
  limit: number = RECENT_ATTEMPTS,
): T[] {
  return [...attempts].sort((a, b) => b.playedAt - a.playedAt).slice(0, limit);
}
