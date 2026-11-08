// Common frame of the Chess.com and Lichess imports: options, progress and
// outcome. Games are stored as they arrive, so a cancelled or failed import
// keeps what was already received.
import { db as defaultDb, type ChessTrainerDb } from "../db/schema.ts";
import {
  ApiError,
  isAbortError,
  type ApiErrorKind,
  type Sleep,
} from "./http.ts";
import { emptySummary, type ImportSummary } from "./importGames.ts";
import { loadUsernames, usernameList } from "./usernames.ts";

export type ApiPlatform = "chesscom" | "lichess";

export type ApiImportProgress =
  /** `archive`: 1-based number of the monthly archive being read. */
  | { platform: "chesscom"; archive: number; archives: number }
  | { platform: "lichess"; received: number };

export interface ApiImportOptions {
  username: string;
  /** Only games started from this time (ms since epoch); all when null. */
  since: number | null;
  signal?: AbortSignal;
  onProgress?: (progress: ApiImportProgress) => void;
  /** Called before each 60 s wait following a 429 response. */
  onRateLimited?: () => void;
  /**
   * Called once the platform has answered for the username (first
   * successful response), before any game is stored.
   */
  onUserFound?: () => Promise<void>;
  fetch?: typeof fetch;
  sleep?: Sleep;
  db?: ChessTrainerDb;
}

export type ApiImportEnd =
  | { kind: "done" }
  | { kind: "cancelled" }
  | { kind: "failed"; error: ApiErrorKind };

export interface ApiImportResult {
  /** Games stored before the end, whatever the end. */
  summary: ImportSummary;
  end: ApiImportEnd;
}

export interface ApiImportContext {
  /** Updated in place as games are stored. */
  summary: ImportSummary;
  /**
   * To call on the first successful response: runs `onUserFound`, then
   * resolves with « Mes pseudos », which colors the stored games.
   */
  userFound: () => Promise<string[]>;
  db: ChessTrainerDb;
}

/** Runs an import body and turns its exceptions into an `ApiImportEnd`. */
export async function runApiImport(
  options: ApiImportOptions,
  body: (context: ApiImportContext) => Promise<void>,
): Promise<ApiImportResult> {
  const db = options.db ?? defaultDb;
  const summary = emptySummary();
  try {
    const userFound = async () => {
      await options.onUserFound?.();
      return usernameList(await loadUsernames(db));
    };
    await body({ summary, userFound, db });
    return { summary, end: { kind: "done" } };
  } catch (error) {
    if (isAbortError(error) || options.signal?.aborted) {
      return { summary, end: { kind: "cancelled" } };
    }
    if (error instanceof ApiError) {
      return { summary, end: { kind: "failed", error: error.kind } };
    }
    throw error;
  }
}
