import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChessTrainerDb } from "../db/schema.ts";
import {
  archivesSince,
  archivesUrl,
  chesscomGameId,
  chessGamesOf,
  importChesscomGames,
} from "./chesscom.ts";
import { saveUsernames } from "./usernames.ts";

const ARCHIVES = archivesUrl("Alice");

function archive(month: string): string {
  return `https://api.chess.com/pub/player/alice/games/${month}`;
}

function pgn(white: string, black: string, utcDate: string): string {
  return `[Event "Live Chess"]
[Site "Chess.com"]
[White "${white}"]
[Black "${black}"]
[Result "0-1"]
[UTCDate "${utcDate}"]
[UTCTime "12:00:00"]
[TimeControl "180"]

1. f3 e5 2. g4 Qh4# 0-1`;
}

function game(id: number, rules: string, utcDate: string) {
  return {
    url: `https://www.chess.com/game/live/${id}`,
    rules,
    pgn: pgn("Bruno", "Alice", utcDate),
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** Fake fetch serving fixed responses by URL, in order for repeated URLs. */
function fakeFetch(routes: Record<string, Response[]>) {
  return vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const response = routes[url]?.shift();
    return response
      ? Promise.resolve(response)
      : Promise.reject(new TypeError(`Unexpected ${url}`));
  });
}

let db: ChessTrainerDb;

beforeEach(async () => {
  db = new ChessTrainerDb("test-chesscom");
  await saveUsernames({ chesscom: "alice", lichess: "" }, db);
});

afterEach(async () => {
  await db.delete();
});

describe("chess.com helpers", () => {
  it("builds the archives url with the lowercase username", () => {
    expect(ARCHIVES).toBe(
      "https://api.chess.com/pub/player/alice/games/archives",
    );
  });

  it("keeps the archives from the month of `since`", () => {
    const all = [archive("2024/01"), archive("2024/02"), archive("2024/03")];
    expect(archivesSince(all, null)).toEqual(all);
    expect(archivesSince(all, Date.UTC(2024, 1, 29, 23))).toEqual([
      archive("2024/02"),
      archive("2024/03"),
    ]);
    expect(archivesSince(all, Date.UTC(2024, 3, 1))).toEqual([]);
  });

  it("takes the id from the end of the game url", () => {
    expect(chesscomGameId("https://www.chess.com/game/live/123456")).toBe(
      "chesscom:123456",
    );
    expect(chesscomGameId("https://www.chess.com/game/daily/987/")).toBe(
      "chesscom:987",
    );
    expect(chesscomGameId("")).toBeNull();
  });

  it("keeps only standard chess games with a pgn", () => {
    const games = chessGamesOf([
      game(1, "chess", "2024.03.01"),
      game(2, "chess960", "2024.03.01"),
      game(3, "crazyhouse", "2024.03.01"),
      { url: "https://www.chess.com/game/live/4", rules: "chess" },
    ]);
    expect(games.map((g) => g.source)).toEqual([
      { platform: "chesscom", id: "chesscom:1" },
    ]);
  });
});

describe("importChesscomGames", () => {
  it("reads the archives in sequence and stores the chess games", async () => {
    const fetch = fakeFetch({
      [ARCHIVES]: [
        json({
          archives: [
            archive("2024/01"),
            archive("2024/02"),
            archive("2024/03"),
          ],
        }),
      ],
      [archive("2024/02")]: [
        json({
          games: [
            game(1, "chess", "2024.01.31"),
            game(2, "chess", "2024.02.10"),
            game(3, "chess960", "2024.02.11"),
          ],
        }),
      ],
      [archive("2024/03")]: [json({ games: [game(2, "chess", "2024.02.10")] })],
    });
    const onProgress = vi.fn();
    const result = await importChesscomGames({
      username: "Alice",
      since: Date.UTC(2024, 1, 1),
      fetch,
      onProgress,
      db,
    });
    expect(result).toEqual({
      summary: { added: 1, duplicates: 1, errors: [] },
      end: { kind: "done" },
    });
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      ARCHIVES,
      archive("2024/02"),
      archive("2024/03"),
    ]);
    expect(onProgress.mock.calls).toEqual([
      [{ platform: "chesscom", archive: 1, archives: 2 }],
      [{ platform: "chesscom", archive: 2, archives: 2 }],
    ]);
    const [stored] = await db.games.toArray();
    expect(stored).toMatchObject({
      id: "chesscom:2",
      platform: "chesscom",
      userColor: "black",
      playedAt: Date.UTC(2024, 1, 10, 12),
    });
  });

  it("retries after a 429 and reports an unknown user", async () => {
    const wait = vi.fn(() => Promise.resolve());
    const onRateLimited = vi.fn();
    const fetch = fakeFetch({
      [ARCHIVES]: [json({}, 429), json({ archives: [archive("2024/03")] })],
      [archive("2024/03")]: [json({ games: [game(5, "chess", "2024.03.02")] })],
    });
    const result = await importChesscomGames({
      username: "alice",
      since: null,
      fetch,
      sleep: wait,
      onRateLimited,
      db,
    });
    expect(result.summary.added).toBe(1);
    expect(wait).toHaveBeenCalledWith(60_000, undefined);
    expect(onRateLimited).toHaveBeenCalledTimes(1);

    const missing = await importChesscomGames({
      username: "nobody",
      since: null,
      fetch: fakeFetch({ [archivesUrl("nobody")]: [json({}, 404)] }),
      db,
    });
    expect(missing.end).toEqual({ kind: "failed", error: "userNotFound" });
  });

  it("keeps the games stored before a cancellation or a failure", async () => {
    const controller = new AbortController();
    const fetch = fakeFetch({
      [ARCHIVES]: [
        json({ archives: [archive("2024/02"), archive("2024/03")] }),
      ],
      [archive("2024/02")]: [json({ games: [game(1, "chess", "2024.02.01")] })],
    });
    const result = await importChesscomGames({
      username: "alice",
      since: null,
      fetch,
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.platform === "chesscom" && progress.archive === 2) {
          controller.abort();
        }
      },
      db,
    });
    expect(result.summary.added).toBe(1);
    // The fake fetch ignores the signal: the missing route fails instead.
    expect(result.end).toEqual({ kind: "cancelled" });

    const failed = await importChesscomGames({
      username: "alice",
      since: null,
      fetch: fakeFetch({
        [ARCHIVES]: [json({ archives: [archive("2024/03")] })],
      }),
      db,
    });
    expect(failed.end).toEqual({ kind: "failed", error: "network" });
    expect(await db.games.count()).toBe(1);
  });

  it("numbers the errors among the received games", async () => {
    const broken = {
      url: "https://www.chess.com/game/live/9",
      rules: "chess",
      pgn: `[White "Bruno"]\n[Black "Alice"]\n\n1. e4 e4 *`,
    };
    const fetch = fakeFetch({
      [ARCHIVES]: [
        json({ archives: [archive("2024/02"), archive("2024/03")] }),
      ],
      [archive("2024/02")]: [json({ games: [game(1, "chess", "2024.02.01")] })],
      [archive("2024/03")]: [json({ games: [broken] })],
    });
    const result = await importChesscomGames({
      username: "alice",
      since: null,
      fetch,
      db,
    });
    expect(result.summary.errors).toEqual([
      expect.objectContaining({ index: 2, white: "Bruno", fileName: null }),
    ]);
  });
});
