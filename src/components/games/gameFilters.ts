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

/** Query parameters of the filters and their values (docs/UI.md I7). */
export const FILTER_PARAMS = {
  platform: "plateforme",
  timeClass: "cadence",
  outcome: "resultat",
  from: "du",
  to: "au",
} as const satisfies Record<keyof GameFilterValues, string>;

const PLATFORM_VALUES: Record<Platform, string> = {
  chesscom: "chesscom",
  lichess: "lichess",
  pgn: "pgn",
  bot: "bot",
};

const TIME_CLASS_VALUES: Record<TimeClass, string> = {
  bullet: "bullet",
  blitz: "blitz",
  rapid: "rapide",
  classical: "classique",
  correspondence: "correspondance",
};

const OUTCOME_VALUES: Record<Outcome, string> = {
  win: "victoire",
  draw: "nulle",
  loss: "defaite",
};

function fromParam<K extends string>(
  values: Record<K, string>,
  param: string | null,
): K | null {
  const entry = Object.entries(values).find(([, value]) => value === param);
  return entry ? (entry[0] as K) : null;
}

function dateParam(param: string | null): string | null {
  return param !== null && localDayStart(param) !== null ? param : null;
}

/** Filters of the page URL; unknown or invalid values are ignored. */
export function parseFilterParams(params: URLSearchParams): GameFilterValues {
  return {
    platform: fromParam(PLATFORM_VALUES, params.get(FILTER_PARAMS.platform)),
    timeClass: fromParam(
      TIME_CLASS_VALUES,
      params.get(FILTER_PARAMS.timeClass),
    ),
    outcome: fromParam(OUTCOME_VALUES, params.get(FILTER_PARAMS.outcome)),
    from: dateParam(params.get(FILTER_PARAMS.from)),
    to: dateParam(params.get(FILTER_PARAMS.to)),
  };
}

/** Query parameters of the filters, without the unset ones. */
export function filterParams(filters: GameFilterValues): URLSearchParams {
  const params = new URLSearchParams();
  const values: Record<keyof GameFilterValues, string | null> = {
    platform: filters.platform && PLATFORM_VALUES[filters.platform],
    timeClass: filters.timeClass && TIME_CLASS_VALUES[filters.timeClass],
    outcome: filters.outcome && OUTCOME_VALUES[filters.outcome],
    from: filters.from,
    to: filters.to,
  };
  for (const key of Object.keys(FILTER_PARAMS) as (keyof GameFilterValues)[]) {
    const value = values[key];
    if (value !== null) {
      params.set(FILTER_PARAMS[key], value);
    }
  }
  return params;
}
