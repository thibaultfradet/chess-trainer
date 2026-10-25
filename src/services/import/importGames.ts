// Manual import: parses PGN sources and stores the games, skipping duplicates.
import { createGamesRepo } from "../db/gamesRepo.ts";
import { db as defaultDb, type ChessTrainerDb } from "../db/schema.ts";
import { importPgn, type PgnImportError } from "./pgn.ts";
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
