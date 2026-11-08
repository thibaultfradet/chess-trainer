import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChessTrainerDb } from "../db/schema.ts";
import { loadUsernames, saveUsernames } from "./usernames.ts";
import {
  lastSyncOf,
  periodStart,
  rememberUsername,
  syncGames,
  syncKey,
  UPDATE_MARGIN_MS,
} from "./sync.ts";

function local(year: number, month: number, day: number, hour = 0): number {
  return new Date(year, month - 1, day, hour).getTime();
}

function pgn(id: string, utcDate: string): string {
  return `[Site "https://lichess.org/${id}"]
[White "Alice"]
[Black "Bruno"]
[Result "1-0"]
[UTCDate "${utcDate}"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0\n\n\n`;
}

/** Fake Lichess serving the games started from the `since` parameter. */
function fakeLichess(games: { pgn: string; playedAt: number }[]) {
  return vi.fn((input: RequestInfo | URL) => {
    const since = Number(new URL(String(input)).searchParams.get("since"));
    const body = games
      .filter((game) => game.playedAt >= since)
      .map((game) => game.pgn)
      .join("");
    return Promise.resolve(new Response(body));
  });
}

let db: ChessTrainerDb;

beforeEach(() => {
  db = new ChessTrainerDb("test-sync");
});

afterEach(async () => {
  await db.delete();
});

describe("periodStart", () => {
  it("goes back whole calendar months", () => {
    const now = local(2026, 10, 24, 15);
    expect(periodStart("1m", now)).toBe(local(2026, 9, 24, 15));
    expect(periodStart("3m", now)).toBe(local(2026, 7, 24, 15));
    expect(periodStart("12m", now)).toBe(local(2025, 10, 24, 15));
    expect(periodStart("all", now)).toBeNull();
  });

  it("clamps to the end of a shorter month", () => {
    expect(periodStart("1m", local(2026, 3, 31))).toBe(local(2026, 2, 28));
    expect(periodStart("3m", local(2026, 5, 31))).toBe(local(2026, 2, 28));
  });
});

describe("syncGames", () => {
  const first = {
    pgn: pgn("aaaaaaaa", "2026.10.01"),
    playedAt: local(2026, 10, 1),
  };
  const second = {
    pgn: pgn("bbbbbbbb", "2026.10.24"),
    playedAt: local(2026, 10, 24, 18),
  };

  it("records the start of a completed import, by platform and username", async () => {
    const fetch = fakeLichess([first]);
    const startedAt = local(2026, 10, 24, 16);
    const result = await syncGames({
      platform: "lichess",
      username: " Alice ",
      mode: { kind: "period", period: "3m" },
      now: () => startedAt,
      fetch,
      db,
    });
    expect(result.summary.added).toBe(1);
    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(url.searchParams.get("since")).toBe(String(local(2026, 7, 24, 16)));
    expect(await lastSyncOf("lichess", "ALICE", db)).toBe(startedAt);
    expect(await lastSyncOf("chesscom", "alice", db)).toBeNull();
    expect(syncKey("lichess", " Alice ")).toBe("lichess:alice");
  });

  it("updates from 24 h before the last import", async () => {
    const startedAt = local(2026, 10, 24, 16);
    await syncGames({
      platform: "lichess",
      username: "alice",
      mode: { kind: "period", period: "all" },
      now: () => startedAt,
      fetch: fakeLichess([first]),
      db,
    });
    // Started before the first import, finished after it.
    const inProgress = {
      pgn: pgn("cccccccc", "2026.10.24"),
      playedAt: local(2026, 10, 24, 15),
    };
    const fetch = fakeLichess([first, inProgress, second]);
    const update = await syncGames({
      platform: "lichess",
      username: "alice",
      mode: { kind: "update" },
      now: () => local(2026, 10, 24, 20),
      fetch,
      db,
    });
    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(url.searchParams.get("since")).toBe(
      String(startedAt - UPDATE_MARGIN_MS),
    );
    expect(update.summary).toEqual({ added: 2, duplicates: 0, errors: [] });
    expect(await db.games.count()).toBe(3);
    expect(await lastSyncOf("lichess", "alice", db)).toBe(
      local(2026, 10, 24, 20),
    );
  });

  it("remembers the username only when « Mes pseudos » has none", async () => {
    await saveUsernames({ chesscom: "Bob", lichess: "" }, db);
    await rememberUsername("lichess", " Alice ", db);
    await rememberUsername("chesscom", "alice", db);
    expect(await loadUsernames(db)).toEqual({
      chesscom: "Bob",
      lichess: "Alice",
    });

    await syncGames({
      platform: "lichess",
      username: "alice",
      mode: { kind: "period", period: "all" },
      fetch: fakeLichess([first]),
      db,
    });
    const [game] = await db.games.toArray();
    expect(game?.userColor).toBe("white");
  });

  it("remembers the username once the platform has found it", async () => {
    await syncGames({
      platform: "lichess",
      username: "alice",
      mode: { kind: "period", period: "all" },
      fetch: fakeLichess([first]),
      db,
    });
    expect(await loadUsernames(db)).toEqual({ chesscom: "", lichess: "alice" });
    const [game] = await db.games.toArray();
    expect(game?.userColor).toBe("white");
  });

  it("does not remember an unknown username, nor one of a failed import", async () => {
    const notFound = await syncGames({
      platform: "chesscom",
      username: "alcie",
      mode: { kind: "period", period: "all" },
      fetch: () => Promise.resolve(new Response("", { status: 404 })),
      db,
    });
    expect(notFound.end).toEqual({ kind: "failed", error: "userNotFound" });
    await syncGames({
      platform: "lichess",
      username: "alice",
      mode: { kind: "period", period: "all" },
      fetch: () => Promise.reject(new TypeError("offline")),
      db,
    });
    expect(await loadUsernames(db)).toEqual({ chesscom: "", lichess: "" });
  });

  it("does not record a failed or cancelled import", async () => {
    const failed = await syncGames({
      platform: "chesscom",
      username: "alice",
      mode: { kind: "period", period: "1m" },
      fetch: () => Promise.reject(new TypeError("offline")),
      db,
    });
    expect(failed.end).toEqual({ kind: "failed", error: "network" });

    const controller = new AbortController();
    controller.abort();
    const cancelled = await syncGames({
      platform: "lichess",
      username: "alice",
      mode: { kind: "period", period: "1m" },
      signal: controller.signal,
      fetch: () => Promise.reject(new DOMException("Aborted", "AbortError")),
      db,
    });
    expect(cancelled.end).toEqual({ kind: "cancelled" });
    expect(await lastSyncOf("chesscom", "alice", db)).toBeNull();
    expect(await lastSyncOf("lichess", "alice", db)).toBeNull();
  });
});
