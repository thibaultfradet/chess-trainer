import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChessTrainerDb } from "../db/schema.ts";
import {
  createPgnStreamSplitter,
  importLichessGames,
  lichessGameId,
  lichessGamesUrl,
} from "./lichess.ts";
import { saveUsernames } from "./usernames.ts";

function pgn(id: string, white: string, black: string): string {
  return `[Event "Rated Blitz game"]
[Site "https://lichess.org/${id}"]
[White "${white}"]
[Black "${black}"]
[Result "1-0"]
[UTCDate "2024.03.15"]
[UTCTime "10:00:00"]
[TimeControl "300+0"]

1. e4 { [%clk 0:05:00] } e5 { [%clk 0:05:00] } 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;
}

const GAME_1 = pgn("abcdEFGH", "Élodie", "Bruno");
const GAME_2 = pgn("ijklMNOP", "Bruno", "élodie");
const GAME_3 = pgn("qrstUVWX", "Carla", "Denis");
/** Lichess separates games with two blank lines. */
const EXPORT = `${GAME_1}\n\n\n${GAME_2}\n\n\n${GAME_3}\n\n\n`;

/** Response streaming `text` in chunks of `size` bytes (UTF-8). */
function streamed(text: string, size: number, status = 200): Response {
  const bytes = new TextEncoder().encode(text);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) {
        controller.enqueue(bytes.slice(i, i + size));
      }
      controller.close();
    },
  });
  return new Response(stream, { status });
}

let db: ChessTrainerDb;

beforeEach(async () => {
  db = new ChessTrainerDb("test-lichess");
  await saveUsernames({ chesscom: "", lichess: "elodie" }, db);
});

afterEach(async () => {
  await db.delete();
});

describe("lichess helpers", () => {
  it("builds the export url with the period", () => {
    const url = new URL(lichessGamesUrl("Élodie", Date.UTC(2024, 0, 1)));
    expect(url.origin + url.pathname).toBe(
      "https://lichess.org/api/games/user/%C3%89lodie",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      clocks: "true",
      opening: "false",
      perfType: "ultraBullet,bullet,blitz,rapid,classical,correspondence",
      since: String(Date.UTC(2024, 0, 1)),
    });
    expect(
      new URL(lichessGamesUrl("bob", null)).searchParams.has("since"),
    ).toBe(false);
  });

  it("takes the id from the Site header", () => {
    expect(lichessGameId(GAME_1)).toBe("lichess:abcdEFGH");
    expect(lichessGameId(`[Site "?"]\n\n1. e4 *`)).toBeNull();
  });
});

describe("createPgnStreamSplitter", () => {
  it("returns the same games whatever the chunk size", () => {
    for (const size of [1, 7, 64, 500, EXPORT.length]) {
      const splitter = createPgnStreamSplitter();
      const games: string[] = [];
      for (let i = 0; i < EXPORT.length; i += size) {
        games.push(...splitter.push(EXPORT.slice(i, i + size)));
      }
      games.push(...splitter.end());
      expect(games).toEqual([GAME_1, GAME_2, GAME_3]);
    }
  });

  it("holds a game back until the next one starts", () => {
    const splitter = createPgnStreamSplitter();
    expect(splitter.push(`${GAME_1}\n\n\n`)).toEqual([]);
    expect(splitter.push(`${GAME_2.slice(0, 10)}`)).toEqual([GAME_1]);
    expect(splitter.push(GAME_2.slice(10))).toEqual([]);
    expect(splitter.end()).toEqual([GAME_2]);
    expect(splitter.end()).toEqual([]);
  });
});

describe("importLichessGames", () => {
  it("imports the stream as it arrives, across chunks and characters", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(streamed(EXPORT, 33)),
    );
    const onProgress = vi.fn();
    const result = await importLichessGames({
      username: "elodie",
      since: Date.UTC(2024, 0, 1),
      fetch,
      onProgress,
      db,
    });
    expect(result).toEqual({
      summary: { added: 3, duplicates: 0, errors: [] },
      end: { kind: "done" },
    });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe(lichessGamesUrl("elodie", Date.UTC(2024, 0, 1)));
    expect(init?.headers).toEqual({ Accept: "application/x-chess-pgn" });
    const counts = onProgress.mock.calls.map(([p]) => p.received as number);
    expect(counts[0]).toBe(0);
    expect(counts.at(-1)).toBe(3);
    expect(counts.length).toBeGreaterThan(2);

    const games = await db.games.orderBy("id").toArray();
    expect(games.map((g) => [g.id, g.platform, g.white, g.userColor])).toEqual([
      ["lichess:abcdEFGH", "lichess", "Élodie", null],
      ["lichess:ijklMNOP", "lichess", "Bruno", null],
      ["lichess:qrstUVWX", "lichess", "Carla", null],
    ]);

    const again = await importLichessGames({
      username: "elodie",
      since: null,
      fetch: () => Promise.resolve(streamed(EXPORT, 1000)),
      db,
    });
    expect(again.summary).toEqual({ added: 0, duplicates: 3, errors: [] });
  });

  it("recognises the user color case-insensitively", async () => {
    await saveUsernames({ chesscom: "", lichess: "Élodie" }, db);
    await importLichessGames({
      username: "Élodie",
      since: null,
      fetch: () => Promise.resolve(streamed(EXPORT, 1000)),
      db,
    });
    const games = await db.games.orderBy("id").toArray();
    expect(games.map((g) => g.userColor)).toEqual(["white", "black", null]);
  });

  it("retries after a 429 and reports an unknown user", async () => {
    const wait = vi.fn(() => Promise.resolve());
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(streamed(EXPORT, 100));
    const result = await importLichessGames({
      username: "elodie",
      since: null,
      fetch,
      sleep: wait,
      db,
    });
    expect(result.summary.added).toBe(3);
    expect(wait).toHaveBeenCalledWith(60_000, undefined);

    const missing = await importLichessGames({
      username: "nobody",
      since: null,
      fetch: () => Promise.resolve(new Response(null, { status: 404 })),
      db,
    });
    expect(missing.end).toEqual({ kind: "failed", error: "userNotFound" });
  });

  it("stops on cancellation and keeps the stored games", async () => {
    const controller = new AbortController();
    const result = await importLichessGames({
      username: "elodie",
      since: null,
      fetch: () => Promise.resolve(streamed(EXPORT, 50)),
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.platform === "lichess" && progress.received === 1) {
          controller.abort();
        }
      },
      db,
    });
    expect(result.end).toEqual({ kind: "cancelled" });
    expect(result.summary.added).toBe(1);
    expect(await db.games.count()).toBe(1);
  });
});
