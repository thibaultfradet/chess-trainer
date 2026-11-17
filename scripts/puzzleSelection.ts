// Selection of the puzzles kept in public/puzzles/ (docs/PUZZLES.md §1),
// used by scripts/build-puzzles.ts. Pure functions, tested.
import {
  gamePathOf,
  puzzleBand,
  type Puzzle,
} from "../src/domain/puzzles/dataset.ts";
import {
  isPuzzleTheme,
  PUZZLE_THEMES,
  type PuzzleTheme,
} from "../src/domain/puzzles/themes.ts";
import { parsePosition, playUci } from "../src/domain/position.ts";

/** Columns of lichess_db_puzzle.csv. */
export const LICHESS_CSV_HEADER =
  "PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate";

/** Number of puzzles kept (decision of 2026-11-23). */
export const PUZZLE_TOTAL = 300_000;

/** Every theme keeps at least this many puzzles, or all of them. */
export const THEME_MINIMUM = 1_000;

/**
 * Quality filters on the lichess statistics: reliable rating (rating
 * deviation), liked by the players (popularity, from -100 to 100) and
 * played enough. The relaxed filter only fills the bands that the strict
 * one leaves short.
 */
export const STRICT_FILTER = {
  maxDeviation: 80,
  minPopularity: 90,
  minPlays: 1_000,
};
export const RELAXED_FILTER = {
  maxDeviation: 90,
  minPopularity: 80,
  minPlays: 300,
};

export interface LichessRow {
  puzzle: Puzzle;
  popularity: number;
  plays: number;
}

/** 0: strict filter, 1: relaxed filter only. */
export type QualityTier = 0 | 1;

function toInteger(value: string): number | null {
  return /^-?\d+$/.test(value) ? Number(value) : null;
}

/**
 * Puzzle of a CSV line of the lichess database. Throws on a line that does
 * not follow the format (the whole file is then suspect).
 */
export function parseLichessRow(line: string): LichessRow {
  if (line.includes('"')) {
    throw new Error(`Unexpected quote in: ${line}`);
  }
  const columns = line.split(",");
  if (columns.length !== 11) {
    throw new Error(`Expected 11 columns in: ${line}`);
  }
  const [id, fen, moves, rating, deviation, popularity, plays, themes, url] =
    columns as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
  const numbers = [rating, deviation, popularity, plays].map(toInteger);
  if (numbers.some((value) => value === null) || !id || !fen || !moves) {
    throw new Error(`Invalid puzzle line: ${line}`);
  }
  const [ratingValue, deviationValue, popularityValue, playsValue] =
    numbers as [number, number, number, number];
  const themeList = themes === "" ? [] : themes.split(" ");
  for (const theme of themeList) {
    if (!isPuzzleTheme(theme)) {
      throw new Error(
        `Unknown theme "${theme}" in puzzle ${id}: add it to src/domain/puzzles/themes.ts`,
      );
    }
  }
  return {
    puzzle: {
      id,
      fen,
      moves: moves.split(" "),
      rating: ratingValue,
      ratingDeviation: deviationValue,
      themes: themeList as PuzzleTheme[],
      game: gamePathOf(url),
    },
    popularity: popularityValue,
    plays: playsValue,
  };
}

function passes(row: LichessRow, filter: typeof STRICT_FILTER): boolean {
  return (
    row.puzzle.ratingDeviation <= filter.maxDeviation &&
    row.popularity >= filter.minPopularity &&
    row.plays >= filter.minPlays
  );
}

/** Quality tier of a row, null when it fails both filters. */
export function qualityTier(row: LichessRow): QualityTier | null {
  if (passes(row, STRICT_FILTER)) {
    return 0;
  }
  return passes(row, RELAXED_FILTER) ? 1 : null;
}

/**
 * Whether the position is legal and every move of the puzzle is legal in
 * turn, with at least the opponent's move and one move of the solver.
 */
export function isPlayablePuzzle(puzzle: Pick<Puzzle, "fen" | "moves">) {
  if (puzzle.moves.length < 2) {
    return false;
  }
  try {
    const pos = parsePosition(puzzle.fen);
    for (const move of puzzle.moves) {
      playUci(pos, move);
    }
    return true;
  } catch {
    return false;
  }
}

/** What the selection needs to know about a candidate puzzle. */
export interface Candidate {
  /** Line number in the CSV file (0 = first puzzle), also the tiebreak. */
  index: number;
  band: number;
  tier: QualityTier;
  popularity: number;
  plays: number;
  /** Indices in `PUZZLE_THEMES`. */
  themes: readonly number[];
}

/** Candidate of a row that passes a filter and has a kept rating. */
export function candidateOf(row: LichessRow, index: number): Candidate | null {
  const band = puzzleBand(row.puzzle.rating);
  const tier = qualityTier(row);
  if (band === null || tier === null) {
    return null;
  }
  return {
    index,
    band,
    tier,
    popularity: row.popularity,
    plays: row.plays,
    themes: row.puzzle.themes.map((theme) => PUZZLE_THEMES.indexOf(theme)),
  };
}

/** Best candidates first: strict filter, popularity, plays, file order. */
export function compareCandidates(a: Candidate, b: Candidate): number {
  return (
    a.tier - b.tier ||
    b.popularity - a.popularity ||
    b.plays - a.plays ||
    a.index - b.index
  );
}

/**
 * Number of puzzles of each band, summing to `total`: as even as possible
 * ("water filling"), never above what a band has, never below `minimum`
 * (puzzles already chosen for the themes). The units left by the rounding
 * go to the lowest bands. Throws if the bands cannot provide `total`.
 */
export function bandQuotas(
  available: ReadonlyMap<number, number>,
  minimum: ReadonlyMap<number, number>,
  total: number,
): Map<number, number> {
  const bands = [...available.keys()].sort((a, b) => a - b);
  const floor = (band: number) => minimum.get(band) ?? 0;
  const cap = (band: number) => Math.max(available.get(band) ?? 0, floor(band));
  const sumAt = (level: number) =>
    bands.reduce(
      (sum, band) => sum + Math.min(cap(band), Math.max(level, floor(band))),
      0,
    );
  const top = Math.max(0, ...bands.map(cap));
  if (sumAt(top) < total) {
    throw new Error(`Only ${sumAt(top)} puzzles available, ${total} wanted`);
  }
  // Highest level whose sum stays within the total.
  let low = 0;
  let high = top;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (sumAt(mid) <= total) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  const quotas = new Map(
    bands.map((band) => [
      band,
      Math.min(cap(band), Math.max(low, floor(band))),
    ]),
  );
  let left = total - sumAt(low);
  for (const band of bands) {
    const quota = quotas.get(band) ?? 0;
    if (left > 0 && quota < cap(band) && quota === low) {
      quotas.set(band, quota + 1);
      left--;
    }
  }
  return quotas;
}

export interface SelectionOptions {
  total: number;
  themeMinimum: number;
}

/**
 * Indices of the kept puzzles (docs/PUZZLES.md §1):
 * 1. for each theme, rarest first, the best candidates until the theme has
 *    `themeMinimum` puzzles (or all of its candidates);
 * 2. then each band is filled with its best remaining candidates up to its
 *    quota (`bandQuotas`).
 */
export function selectPuzzles(
  candidates: readonly Candidate[],
  { total, themeMinimum }: SelectionOptions,
): Set<number> {
  const sorted = [...candidates].sort(compareCandidates);
  const selected = new Set<number>();
  const themeCounts = new Array<number>(PUZZLE_THEMES.length).fill(0);
  const bandCounts = new Map<number, number>();
  const available = new Map<number, number>();
  const themeAvailable = new Array<number>(PUZZLE_THEMES.length).fill(0);
  for (const candidate of sorted) {
    available.set(candidate.band, (available.get(candidate.band) ?? 0) + 1);
    for (const theme of candidate.themes) {
      themeAvailable[theme] = (themeAvailable[theme] ?? 0) + 1;
    }
  }

  const select = (candidate: Candidate) => {
    selected.add(candidate.index);
    bandCounts.set(candidate.band, (bandCounts.get(candidate.band) ?? 0) + 1);
    for (const theme of candidate.themes) {
      themeCounts[theme] = (themeCounts[theme] ?? 0) + 1;
    }
  };

  const themesByRarity = PUZZLE_THEMES.map((_, theme) => theme)
    .filter((theme) => (themeAvailable[theme] ?? 0) > 0)
    .sort(
      (a, b) => (themeAvailable[a] ?? 0) - (themeAvailable[b] ?? 0) || a - b,
    );
  for (const theme of themesByRarity) {
    const target = Math.min(themeMinimum, themeAvailable[theme] ?? 0);
    for (const candidate of sorted) {
      if ((themeCounts[theme] ?? 0) >= target) {
        break;
      }
      if (!selected.has(candidate.index) && candidate.themes.includes(theme)) {
        select(candidate);
      }
    }
  }
  if (selected.size > total) {
    throw new Error(
      `The themes alone need ${selected.size} puzzles, more than ${total}`,
    );
  }

  const quotas = bandQuotas(available, bandCounts, total);
  for (const candidate of sorted) {
    const count = bandCounts.get(candidate.band) ?? 0;
    if (
      !selected.has(candidate.index) &&
      count < (quotas.get(candidate.band) ?? 0)
    ) {
      select(candidate);
    }
  }
  return selected;
}
