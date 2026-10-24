import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createGamesRepo, type GamesRepo } from "./gamesRepo.ts";
import { ChessTrainerDb, type GameRecord } from "./schema.ts";
import { createSettingsRepo, type SettingsRepo } from "./settingsRepo.ts";

let dbCounter = 0;
let db: ChessTrainerDb;
let games: GamesRepo;
let settings: SettingsRepo;

beforeEach(() => {
  dbCounter += 1;
  db = new ChessTrainerDb(`test-${dbCounter}`);
  games = createGamesRepo(db);
  settings = createSettingsRepo(db);
});

afterEach(async () => {
  await db.delete();
});

function game(id: string, overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    id,
    platform: "pgn",
    white: "Alice",
    black: "Bruno",
    whiteElo: 1500,
    blackElo: 1480,
    result: "1-0",
    playedAt: Date.UTC(2024, 0, 1),
    timeControl: "300+0",
    timeClass: "blitz",
    userColor: "white",
    pgn: "1. e4 e5 1-0",
    ...overrides,
  };
}

describe("gamesRepo", () => {
  it("adds and gets a game", async () => {
    expect(await games.add(game("pgn:a"))).toBe(true);
    expect(await games.get("pgn:a")).toEqual(game("pgn:a"));
    expect(await games.get("pgn:missing")).toBeUndefined();
  });

  it("does not overwrite an existing game on add", async () => {
    await games.add(game("pgn:a", { white: "First" }));
    expect(await games.add(game("pgn:a", { white: "Second" }))).toBe(false);
    expect((await games.get("pgn:a"))?.white).toBe("First");
  });

  it("ignores duplicates in bulkAdd, in the database and in the batch", async () => {
    await games.add(game("pgn:a"));
    const result = await games.bulkAdd([
      game("pgn:a"),
      game("pgn:b"),
      game("pgn:b"),
      game("pgn:c"),
    ]);
    expect(result).toEqual({ added: 2, duplicates: 2 });
    expect(await db.games.count()).toBe(3);

    const again = await games.bulkAdd([game("pgn:b"), game("pgn:c")]);
    expect(again).toEqual({ added: 0, duplicates: 2 });
    expect(await db.games.count()).toBe(3);
  });

  it("lists games by date, most recent first, undated last", async () => {
    await games.bulkAdd([
      game("pgn:old", { playedAt: Date.UTC(2023, 5, 1) }),
      game("pgn:undated", { playedAt: null }),
      game("pgn:new", { playedAt: Date.UTC(2024, 5, 1) }),
    ]);
    const ids = (await games.list()).map((g) => g.id);
    expect(ids).toEqual(["pgn:new", "pgn:old", "pgn:undated"]);
  });

  it("filters the list", async () => {
    await games.bulkAdd([
      game("pgn:a", { platform: "lichess", timeClass: "bullet" }),
      game("pgn:b", { result: "0-1", userColor: "black" }),
      game("pgn:c", { playedAt: Date.UTC(2022, 0, 1) }),
      game("pgn:d", { playedAt: null, userColor: null }),
    ]);
    const ids = async (filters: Parameters<GamesRepo["list"]>[0]) =>
      (await games.list(filters)).map((g) => g.id).sort();

    expect(await ids({ platform: "lichess" })).toEqual(["pgn:a"]);
    expect(await ids({ timeClass: "blitz" })).toEqual([
      "pgn:b",
      "pgn:c",
      "pgn:d",
    ]);
    expect(await ids({ result: "0-1" })).toEqual(["pgn:b"]);
    expect(await ids({ userColor: "white" })).toEqual(["pgn:a", "pgn:c"]);
    expect(await ids({ from: Date.UTC(2023, 0, 1) })).toEqual([
      "pgn:a",
      "pgn:b",
    ]);
    expect(await ids({ to: Date.UTC(2023, 0, 1) })).toEqual(["pgn:c"]);
  });

  it("deletes a game", async () => {
    await games.add(game("pgn:a"));
    await games.delete("pgn:a");
    expect(await games.get("pgn:a")).toBeUndefined();
  });
});

describe("settingsRepo", () => {
  it("returns undefined for a setting never saved", async () => {
    expect(await settings.get("usernames")).toBeUndefined();
  });

  it("saves and overwrites a setting", async () => {
    await settings.set("usernames", { chesscom: "alice", lichess: "" });
    await settings.set("usernames", { chesscom: "alice", lichess: "alice2" });
    expect(await settings.get("usernames")).toEqual({
      chesscom: "alice",
      lichess: "alice2",
    });
  });
});
