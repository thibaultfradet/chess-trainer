// Lichess import: PGN export of the user's games, read as a stream and
// stored game by game as it arrives.
import {
  runApiImport,
  type ApiImportOptions,
  type ApiImportResult,
} from "./apiImport.ts";
import { ApiError, apiGet } from "./http.ts";
import {
  accumulateSummary,
  storeApiGames,
  type ApiGame,
} from "./importGames.ts";

const API_BASE = "https://lichess.org/api/games/user";

/** Standard chess speeds; variants are left out. */
const PERF_TYPES = [
  "ultraBullet",
  "bullet",
  "blitz",
  "rapid",
  "classical",
  "correspondence",
];

export function lichessGamesUrl(username: string, since: number | null) {
  const params = new URLSearchParams({
    clocks: "true",
    opening: "false",
    perfType: PERF_TYPES.join(","),
  });
  if (since !== null) {
    params.set("since", String(since));
  }
  return `${API_BASE}/${encodeURIComponent(username.trim())}?${params}`;
}

const SITE_ID = /^\s*\[Site\s+"https?:\/\/lichess\.org\/([A-Za-z0-9]+)/m;

/** `lichess:` + game id of the `Site` header, null when absent. */
export function lichessGameId(pgn: string): string | null {
  const match = SITE_ID.exec(pgn);
  return match ? `lichess:${match[1]}` : null;
}

/**
 * End of a game in the export: a blank line followed by the header of the
 * next game. Lichess comments hold no blank line.
 */
const GAME_BOUNDARY = /\r?\n[ \t]*\r?\n(?=[ \t]*\[)/;

/**
 * Splits a PGN stream into games: `push` returns the games completed by a
 * chunk, `end` the last one. A game may span several chunks.
 */
export function createPgnStreamSplitter() {
  let buffer = "";
  const complete = (parts: string[]) =>
    parts.map((part) => part.trim()).filter((part) => part !== "");
  return {
    push(chunk: string): string[] {
      const parts = (buffer + chunk).split(GAME_BOUNDARY);
      buffer = parts.pop() ?? "";
      return complete(parts);
    },
    end(): string[] {
      const rest = complete([buffer]);
      buffer = "";
      return rest;
    },
  };
}

function toApiGame(pgn: string): ApiGame {
  return { pgn, source: { platform: "lichess", id: lichessGameId(pgn) } };
}

/**
 * Imports the standard games of a Lichess user started from
 * `options.since`, storing them chunk by chunk as the export streams in.
 */
export function importLichessGames(
  options: ApiImportOptions,
): Promise<ApiImportResult> {
  return runApiImport(options, async ({ summary, userFound, db }) => {
    const response = await apiGet(
      lichessGamesUrl(options.username, options.since),
      {
        headers: { Accept: "application/x-chess-pgn" },
        signal: options.signal,
        onRateLimited: options.onRateLimited,
        fetch: options.fetch,
        sleep: options.sleep,
      },
    );
    if (!response.body) {
      throw new ApiError("http", "Empty body");
    }
    const usernames = await userFound();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const splitter = createPgnStreamSplitter();
    let received = 0;
    options.onProgress?.({ platform: "lichess", received });

    const store = async (pgns: string[]) => {
      if (pgns.length === 0) {
        return;
      }
      accumulateSummary(
        summary,
        await storeApiGames(pgns.map(toApiGame), {
          firstIndex: received + 1,
          usernames,
          db,
        }),
      );
      received += pgns.length;
      options.onProgress?.({ platform: "lichess", received });
    };

    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (error) {
        if (options.signal?.aborted) {
          throw error;
        }
        throw new ApiError("network", String(error));
      }
      if (chunk.done) {
        break;
      }
      await store(splitter.push(decoder.decode(chunk.value, { stream: true })));
      if (options.signal?.aborted) {
        await reader.cancel();
        throw new DOMException("Aborted", "AbortError");
      }
    }
    await store(splitter.push(decoder.decode()).concat(splitter.end()));
  });
}
