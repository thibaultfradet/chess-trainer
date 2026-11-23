// Choice of the next puzzle (docs/PUZZLES.md §2 and decision PB1): the
// rating aimed at is the user's, shifted by the difficulty; the puzzles are
// searched within ±100 points of it, then in wider and wider windows.
import { PUZZLE_MAX_RATING, PUZZLE_MIN_RATING } from "./dataset.ts";

export const PUZZLE_DIFFICULTIES = [
  "easiest",
  "easier",
  "normal",
  "harder",
  "hardest",
] as const;

export type PuzzleDifficulty = (typeof PUZZLE_DIFFICULTIES)[number];

export const DEFAULT_PUZZLE_DIFFICULTY: PuzzleDifficulty = "normal";

/** Shift of the rating aimed at, as on lichess. */
export const DIFFICULTY_OFFSETS: Record<PuzzleDifficulty, number> = {
  easiest: -600,
  easier: -300,
  normal: 0,
  harder: 300,
  hardest: 600,
};

/** Half width of the first window, and step of the next ones. */
export const RATING_WINDOW_STEP = 100;

export function isPuzzleDifficulty(value: unknown): value is PuzzleDifficulty {
  return PUZZLE_DIFFICULTIES.includes(value as PuzzleDifficulty);
}

/** Rating aimed at, within the ratings of the puzzles. */
export function targetRating(
  userRating: number,
  difficulty: PuzzleDifficulty,
): number {
  const target = Math.round(userRating) + DIFFICULTY_OFFSETS[difficulty];
  return Math.min(PUZZLE_MAX_RATING, Math.max(PUZZLE_MIN_RATING, target));
}

export interface RatingWindow {
  min: number;
  max: number;
}

/**
 * Windows searched in turn: ±100, ±200… around the target, until the last
 * one covers every puzzle rating.
 */
export function ratingWindows(target: number): RatingWindow[] {
  const windows: RatingWindow[] = [];
  for (let half = RATING_WINDOW_STEP; ; half += RATING_WINDOW_STEP) {
    const min = Math.max(PUZZLE_MIN_RATING, target - half);
    const max = Math.min(PUZZLE_MAX_RATING, target + half);
    windows.push({ min, max });
    if (min === PUZZLE_MIN_RATING && max === PUZZLE_MAX_RATING) {
      return windows;
    }
  }
}

/** Uniform choice in a list, undefined when it is empty. */
export function pickRandom<T>(
  items: readonly T[],
  random: () => number,
): T | undefined {
  return items[Math.floor(random() * items.length)];
}
