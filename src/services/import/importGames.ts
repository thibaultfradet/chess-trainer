// Import pipeline: parses PGN sources or games received from the APIs and
// stores them, skipping duplicates.
import { createGamesRepo } from "../db/gamesRepo.ts";
import {
  db as defaultDb,
  type ChessTrainerDb,
  type GameRecord,
} from "../db/schema.ts";
import {
  importPgn,
  parseGame,
  type GameSource,
  type PgnImportError,
} from "./pgn.ts";
import { loadUsernames, usernameList } from "./usernames.ts";

export interface PgnSource {
  text: string;
  /** Name of the file, null for a pasted text. */
  fileName: string | null;
}

export interface SourcedImportError extends PgnImportError {
  /** Name of the file the game comes from, null for a pasted text. */
  fileName: string | null;
}

export interface ImportSummary {
  added: number;
  duplicates: number;
  errors: SourcedImportError[];
}

/** Imports every game of the sources; game errors do not stop the others. */
export async function importPgnSources(
  sources: readonly PgnSource[],
  db: ChessTrainerDb = defaultDb,
): Promise<ImportSummary> {
  const usernames = usernameList(await loadUsernames(db));
  const parsed = await Promise.all(
    sources.map(async (source) => ({
      source,
      result: await importPgn(source.text, usernames),
    })),
  );
  const games = parsed.flatMap(({ result }) => result.games);
  const errors = parsed.flatMap(({ source, result }) =>
    result.errors.map((error) => ({ ...error, fileName: source.fileName })),
  );
  const { added, duplicates } = await createGamesRepo(db).bulkAdd(games);
  return { added, duplicates, errors };
}

/** A game received from the Chess.com or Lichess API. */
export interface ApiGame {
  pgn: string;
  source: GameSource;
}

export function emptySummary(): ImportSummary {
  return { added: 0, duplicates: 0, errors: [] };
}

/**
 * Parses and stores games received from an API. `firstIndex` is the 1-based
 * number of the first game among those received, for error messages. Games
 * that started before `since` (ms) are skipped without being counted.
 */
export async function storeApiGames(
  games: readonly ApiGame[],
  options: {
    firstIndex: number;
    usernames: readonly string[];
    since?: number | null;
    db?: ChessTrainerDb;
  },
): Promise<ImportSummary> {
  const { firstIndex, usernames, since = null, db = defaultDb } = options;
  const records: GameRecord[] = [];
  const errors: SourcedImportError[] = [];
  for (const [i, { pgn, source }] of games.entries()) {
    const parsed = await parseGame(pgn, usernames, source);
    if (!parsed) {
      continue;
    }
    if (!parsed.ok) {
      const { white, black, reason } = parsed;
      errors.push({
        index: firstIndex + i,
        white,
        black,
        reason,
        fileName: null,
      });
      continue;
    }
    const { playedAt } = parsed.game;
    if (since !== null && playedAt !== null && playedAt < since) {
      continue;
    }
    records.push(parsed.game);
  }
  const { added, duplicates } = await createGamesRepo(db).bulkAdd(records);
  return { added, duplicates, errors };
}

/** Adds `part` to `total`, in place. */
export function accumulateSummary(
  total: ImportSummary,
  part: ImportSummary,
): void {
  total.added += part.added;
  total.duplicates += part.duplicates;
  total.errors.push(...part.errors);
}
