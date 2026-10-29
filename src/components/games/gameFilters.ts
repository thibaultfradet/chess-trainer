// Filters and pagination of the games page (pure functions).
import type {
  GameRecord,
  Platform,
  TimeClass,
} from "../../services/db/schema.ts";
import { resultBadge } from "./gameFormat.ts";

export type Outcome = "win" | "draw" | "loss";

/** Games page filters; null means « Toutes » / « Tous » or no bound. */
export interface GameFilterValues {
  platform: Platform | null;
  timeClass: TimeClass | null;
  /** From the user's point of view. */
  outcome: Outcome | null;
  /** Inclusive local dates `YYYY-MM-DD`, as given by `<input type="date">`. */
  from: string | null;
  to: string | null;
}

export const NO_FILTERS: GameFilterValues = {
  platform: null,
  timeClass: null,
  outcome: null,
  from: null,
  to: null,
};

export const PAGE_SIZE = 50;

/** Local midnight of a `YYYY-MM-DD` date, null when invalid. */
export function localDayStart(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return null;
  }
  const [year, month, day] = [match[1], match[2], match[3]].map(Number) as [
    number,
    number,
    number,
  ];
  const value = new Date(year, month - 1, day);
  if (value.getMonth() !== month - 1 || value.getDate() !== day) {
    return null;
  }
  return value.getTime();
}

/** First instant after a local `YYYY-MM-DD` day, null when invalid. */
function localDayEnd(date: string): number | null {
  const start = localDayStart(date);
  if (start === null) {
    return null;
  }
  const next = new Date(start);
  next.setDate(next.getDate() + 1);
  return next.getTime();
}

/** Result of a game for the user, null when unknown (no color or `*`). */
export function outcomeOf(game: GameRecord): Outcome | null {
  const badge = resultBadge(game);
  return badge?.kind === "outcome" ? badge.outcome : null;
}

/**
 * Whether a game passes every filter. A game without a known date is left
 * out as soon as a date bound is set.
 */
export function matchesFilters(
  game: GameRecord,
  filters: GameFilterValues,
): boolean {
  if (filters.platform !== null && game.platform !== filters.platform) {
    return false;
  }
  if (filters.timeClass !== null && game.timeClass !== filters.timeClass) {
    return false;
  }
  if (filters.outcome !== null && outcomeOf(game) !== filters.outcome) {
    return false;
  }
  const from = filters.from === null ? null : localDayStart(filters.from);
  const to = filters.to === null ? null : localDayEnd(filters.to);
  if (from !== null || to !== null) {
    if (game.playedAt === null) {
      return false;
    }
    if (from !== null && game.playedAt < from) {
      return false;
    }
    if (to !== null && game.playedAt >= to) {
      return false;
    }
  }
  return true;
}

export function filterGames(
  games: readonly GameRecord[],
  filters: GameFilterValues,
): GameRecord[] {
  return games.filter((game) => matchesFilters(game, filters));
}

export function hasFilters(filters: GameFilterValues): boolean {
  return Object.values(filters).some((value) => value !== null);
}
