// Puzzles of the lichess puzzle database and format of the files of
// public/puzzles/ (docs/PUZZLES.md §1). The files are written by
// scripts/build-puzzles.ts and read by the import of the puzzles page.
import { isPuzzleTheme, type PuzzleTheme } from "./themes.ts";

export interface Puzzle {
  /** Lichess puzzle id. */
  id: string;
  /** Position before the opponent's move, as in the lichess database. */
  fen: string;
  /** UCI moves: the opponent's move, then the solution. */
  moves: string[];
  /** Lichess rating of the puzzle (Glicko-2). */
  rating: number;
  ratingDeviation: number;
  themes: PuzzleTheme[];
  /** Path of the source game on lichess.org, `game/787zsVup/black#48`. */
  game: string;
}

/**
 * One puzzle of a file: id, FEN, moves (space-separated), rating, rating
 * deviation, themes (space-separated), game path.
 */
export type PuzzleEntry = [
  id: string,
  fen: string,
  moves: string,
  rating: number,
  ratingDeviation: number,
  themes: string,
  game: string,
];

/** Ratings kept in the files: the 13 bands from 400 to 2999. */
export const PUZZLE_MIN_RATING = 400;
export const PUZZLE_MAX_RATING = 2999;
export const PUZZLE_BAND_WIDTH = 200;

/** Lower bound of each band, one file per band. */
export const PUZZLE_BANDS: readonly number[] = Array.from(
  {
    length: (PUZZLE_MAX_RATING + 1 - PUZZLE_MIN_RATING) / PUZZLE_BAND_WIDTH,
  },
  (_, index) => PUZZLE_MIN_RATING + index * PUZZLE_BAND_WIDTH,
);

/** Folder of the files, under public/ and under the base URL. */
export const PUZZLE_FOLDER = "puzzles";
export const PUZZLE_INDEX_FILE = "index.json";

const LICHESS_URL = "https://lichess.org/";

/** Band of a rating, null outside the kept ratings. */
export function puzzleBand(rating: number): number | null {
  if (rating < PUZZLE_MIN_RATING || rating > PUZZLE_MAX_RATING) {
    return null;
  }
  return (
    PUZZLE_MIN_RATING +
    Math.floor((rating - PUZZLE_MIN_RATING) / PUZZLE_BAND_WIDTH) *
      PUZZLE_BAND_WIDTH
  );
}

/** `puzzles-0400.json` for the band starting at 400. */
export function puzzleFileName(band: number): string {
  return `puzzles-${String(band).padStart(4, "0")}.json`;
}

/** Content of `index.json`. */
export interface PuzzleIndex {
  /** Changes whenever the content of the files changes. */
  version: string;
  count: number;
  files: PuzzleIndexFile[];
}

export interface PuzzleIndexFile {
  name: string;
  band: number;
  count: number;
}

export function encodePuzzle(puzzle: Puzzle): PuzzleEntry {
  return [
    puzzle.id,
    puzzle.fen,
    puzzle.moves.join(" "),
    puzzle.rating,
    puzzle.ratingDeviation,
    puzzle.themes.join(" "),
    puzzle.game,
  ];
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

function isRating(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Puzzle of a file entry. Throws on a malformed entry. */
export function decodePuzzle(entry: unknown): Puzzle {
  if (!Array.isArray(entry) || entry.length !== 7) {
    throw new Error(`Invalid puzzle entry: ${JSON.stringify(entry)}`);
  }
  const [id, fen, moves, rating, ratingDeviation, themes, game] =
    entry as unknown[];
  if (
    !isString(id) ||
    !isString(fen) ||
    !isString(moves) ||
    !isRating(rating) ||
    !isRating(ratingDeviation) ||
    typeof themes !== "string" ||
    !isString(game)
  ) {
    throw new Error(`Invalid puzzle entry: ${JSON.stringify(entry)}`);
  }
  const moveList = moves.split(" ");
  if (moveList.length < 2) {
    throw new Error(`Puzzle ${id} has no solution`);
  }
  const themeList = themes === "" ? [] : themes.split(" ");
  const unknown = themeList.find((theme) => !isPuzzleTheme(theme));
  if (unknown !== undefined) {
    throw new Error(`Puzzle ${id} has an unknown theme: ${unknown}`);
  }
  return {
    id,
    fen,
    moves: moveList,
    rating,
    ratingDeviation,
    themes: themeList as PuzzleTheme[],
    game,
  };
}

/** Content of `index.json`. Throws on a malformed index. */
export function parsePuzzleIndex(json: unknown): PuzzleIndex {
  const index = json as Partial<PuzzleIndex> | null;
  if (
    typeof index !== "object" ||
    index === null ||
    !isString(index.version) ||
    !isRating(index.count) ||
    !Array.isArray(index.files)
  ) {
    throw new Error("Invalid puzzle index");
  }
  let total = 0;
  for (const file of index.files as unknown[]) {
    const { name, band, count } = (file ?? {}) as Partial<PuzzleIndexFile>;
    if (!isString(name) || !isRating(band) || !isRating(count)) {
      throw new Error("Invalid puzzle index");
    }
    if (!/^puzzles-\d{4}\.json$/.test(name)) {
      throw new Error(`Invalid puzzle file name: ${name}`);
    }
    total += count;
  }
  if (total !== index.count) {
    throw new Error("Invalid puzzle index: counts do not add up");
  }
  return index as PuzzleIndex;
}

/** Address of the source game of a puzzle on lichess.org. */
export function puzzleGameUrl(puzzle: Pick<Puzzle, "game">): string {
  return LICHESS_URL + puzzle.game;
}

/** Game path of a lichess `GameUrl`, `game/787zsVup/black#48`. */
export function gamePathOf(url: string): string {
  if (!url.startsWith(LICHESS_URL) || url.length === LICHESS_URL.length) {
    throw new Error(`Not a lichess game URL: ${url}`);
  }
  return url.slice(LICHESS_URL.length);
}
