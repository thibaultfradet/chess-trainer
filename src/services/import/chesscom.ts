// Chess.com import through the official public API (no scraping): monthly
// archives of the player, read one after the other.
import {
  runApiImport,
  type ApiImportOptions,
  type ApiImportResult,
} from "./apiImport.ts";
import { ApiError, apiGet, type ApiFetchOptions } from "./http.ts";
import {
  accumulateSummary,
  storeApiGames,
  type ApiGame,
} from "./importGames.ts";

const API_BASE = "https://api.chess.com/pub/player";

export function archivesUrl(username: string): string {
  return `${API_BASE}/${encodeURIComponent(username.trim().toLowerCase())}/games/archives`;
}

const ARCHIVE_MONTH = /\/games\/(\d{4})\/(\d{2})\/?$/;

/**
 * Archives that may hold games started from `since` (ms): a game is filed
 * under the month it ended, never before the month it started (UTC). All
 * archives when `since` is null; unrecognised URLs are kept.
 */
export function archivesSince(
  archives: readonly string[],
  since: number | null,
): string[] {
  if (since === null) {
    return [...archives];
  }
  const start = new Date(since);
  const first = start.getUTCFullYear() * 12 + start.getUTCMonth();
  return archives.filter((url) => {
    const match = ARCHIVE_MONTH.exec(url);
    if (!match) {
      return true;
    }
    return Number(match[1]) * 12 + Number(match[2]) - 1 >= first;
  });
}

/** `chesscom:` + last segment of the game URL, null if it has none. */
export function chesscomGameId(url: string): string | null {
  const last = url
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .split("/")
    .pop();
  return last ? `chesscom:${last}` : null;
}

interface ChesscomGame {
  url?: unknown;
  pgn?: unknown;
  rules?: unknown;
}

/** Standard chess games of an archive, with their id. */
export function chessGamesOf(games: readonly ChesscomGame[]): ApiGame[] {
  return games.flatMap((game) => {
    if (game.rules !== "chess" || typeof game.pgn !== "string") {
      return [];
    }
    const id = typeof game.url === "string" ? chesscomGameId(game.url) : null;
    return [{ pgn: game.pgn, source: { platform: "chesscom", id } }];
  });
}

async function getJson(url: string, options: ApiFetchOptions) {
  const response = await apiGet(url, options);
  try {
    return (await response.json()) as unknown;
  } catch {
    throw new ApiError("http", "Invalid JSON");
  }
}

function arrayField(json: unknown, field: string): unknown[] {
  const value =
    typeof json === "object" && json !== null
      ? (json as Record<string, unknown>)[field]
      : undefined;
  if (!Array.isArray(value)) {
    throw new ApiError("http", `Missing ${field}`);
  }
  return value as unknown[];
}

/**
 * Imports the standard games of a Chess.com player started from
 * `options.since`. Requests are sequential; each archive is stored as soon
 * as it is read.
 */
export function importChesscomGames(
  options: ApiImportOptions,
): Promise<ApiImportResult> {
  const fetchOptions: ApiFetchOptions = {
    signal: options.signal,
    onRateLimited: options.onRateLimited,
    fetch: options.fetch,
    sleep: options.sleep,
  };
  return runApiImport(options, async ({ summary, userFound, db }) => {
    const all = arrayField(
      await getJson(archivesUrl(options.username), fetchOptions),
      "archives",
    ).filter((url): url is string => typeof url === "string");
    const usernames = await userFound();
    const archives = archivesSince(all, options.since);
    let received = 0;
    for (const [i, url] of archives.entries()) {
      options.onProgress?.({
        platform: "chesscom",
        archive: i + 1,
        archives: archives.length,
      });
      const games = chessGamesOf(
        arrayField(await getJson(url, fetchOptions), "games") as ChesscomGame[],
      );
      accumulateSummary(
        summary,
        await storeApiGames(games, {
          firstIndex: received + 1,
          usernames,
          since: options.since,
          db,
        }),
      );
      received += games.length;
    }
  });
}
