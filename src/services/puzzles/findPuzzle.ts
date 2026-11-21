// Next puzzle of the puzzles page (docs/PUZZLES.md §2): a random puzzle
// never attempted, in the narrowest rating window around the target that
// has one, with the theme chosen if any.
import {
  pickRandom,
  ratingWindows,
  type RatingWindow,
} from "../../domain/puzzles/selection.ts";
import type { PuzzleTheme } from "../../domain/puzzles/themes.ts";
import type { PuzzlesRepo } from "../db/puzzlesRepo.ts";
import type { PuzzleRecord } from "../db/schema.ts";

/**
 * Below this many puzzles, a theme is read whole once and filtered by
 * rating in memory; above, each rating window is read and filtered by
 * theme.
 */
export const THEME_READ_LIMIT = 20_000;

export interface FindPuzzleDeps {
  puzzles: Pick<
    PuzzlesRepo,
    "get" | "idsInRange" | "inRange" | "countWithTheme" | "withTheme"
  >;
  random(): number;
}

export interface PuzzleQuery {
  target: number;
  theme: PuzzleTheme | null;
  /** Puzzles already attempted, never proposed again. */
  exclude: ReadonlySet<string>;
}

function inWindow(puzzle: PuzzleRecord, { min, max }: RatingWindow): boolean {
  return puzzle.rating >= min && puzzle.rating <= max;
}

/** A puzzle matching the query, null when none is left. */
export async function findPuzzle(
  deps: FindPuzzleDeps,
  { target, theme, exclude }: PuzzleQuery,
): Promise<PuzzleRecord | null> {
  const windows = ratingWindows(target);
  if (theme === null) {
    for (const { min, max } of windows) {
      const ids = (await deps.puzzles.idsInRange(min, max)).filter(
        (id) => !exclude.has(id),
      );
      const id = pickRandom(ids, deps.random);
      if (id !== undefined) {
        return (await deps.puzzles.get(id)) ?? null;
      }
    }
    return null;
  }
  const fresh = (puzzle: PuzzleRecord) => !exclude.has(puzzle.id);
  if ((await deps.puzzles.countWithTheme(theme)) <= THEME_READ_LIMIT) {
    const all = (await deps.puzzles.withTheme(theme)).filter(fresh);
    for (const window of windows) {
      const found = pickRandom(
        all.filter((puzzle) => inWindow(puzzle, window)),
        deps.random,
      );
      if (found !== undefined) {
        return found;
      }
    }
    return null;
  }
  for (const { min, max } of windows) {
    const found = pickRandom(
      (await deps.puzzles.inRange(min, max)).filter(
        (puzzle) => fresh(puzzle) && puzzle.themes.includes(theme),
      ),
      deps.random,
    );
    if (found !== undefined) {
      return found;
    }
  }
  return null;
}
