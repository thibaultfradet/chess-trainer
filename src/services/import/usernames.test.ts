import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createGamesRepo } from "../db/gamesRepo.ts";
import { ChessTrainerDb, type GameRecord } from "../db/schema.ts";
import {
  EMPTY_USERNAMES,
  loadUsernames,
  sameUsernames,
  saveUsernames,
  userColorOf,
  usernameList,
} from "./usernames.ts";

describe("userColorOf", () => {
  it("finds the user color case-insensitively", () => {
    expect(userColorOf("Alice", "Bruno", ["alice"])).toBe("white");
    expect(userColorOf("Carla", "ALICE", ["", " Alice "])).toBe("black");
    expect(userColorOf("Carla", "Bruno", ["alice", "alice2"])).toBeNull();
    expect(userColorOf("Carla", "Bruno", [])).toBeNull();
  });
});

describe("usernameList", () => {
  it("keeps the non-empty trimmed usernames", () => {
    expect(usernameList({ chesscom: " alice ", lichess: "" })).toEqual([
      "alice",
    ]);
    expect(usernameList({ chesscom: "a", lichess: "b" })).toEqual(["a", "b"]);
  });
});

describe("sameUsernames", () => {
  it("compares the trimmed usernames of both platforms", () => {
    expect(
      sameUsernames(
        { chesscom: " alice ", lichess: "" },
        { chesscom: "alice", lichess: " " },
      ),
    ).toBe(true);
    expect(
      sameUsernames(
        { chesscom: "alice", lichess: "" },
        { chesscom: "alice", lichess: "bob" },
      ),
    ).toBe(false);
    expect(
      sameUsernames(
        { chesscom: "alice", lichess: "" },
        { chesscom: "Alice", lichess: "" },
      ),
    ).toBe(false);
  });
});

describe("saveUsernames", () => {
  let db: ChessTrainerDb;

  beforeEach(() => {
    db = new ChessTrainerDb("test-usernames");
  });

  afterEach(async () => {
    await db.delete();
  });

  const game = (id: string, white: string, black: string): GameRecord => ({
    id,
    platform: "pgn",
    white,
    black,
    whiteElo: null,
    blackElo: null,
    result: "*",
    playedAt: null,
    timeControl: null,
    timeClass: null,
    userColor: null,
    pgn: "",
  });

  it("returns empty usernames when none were saved", async () => {
    expect(await loadUsernames(db)).toEqual(EMPTY_USERNAMES);
  });

  it("saves trimmed usernames and recomputes the user colors", async () => {
    const games = createGamesRepo(db);
    await games.bulkAdd([
      game("pgn:a", "Alice", "Bruno"),
      game("pgn:b", "Carla", "ALICE2"),
      game("pgn:c", "Denis", "Emma"),
    ]);

    await saveUsernames({ chesscom: " alice ", lichess: "alice2" }, db);
    expect(await loadUsernames(db)).toEqual({
      chesscom: "alice",
      lichess: "alice2",
    });
    const colors = async () =>
      (await db.games.orderBy("id").toArray()).map((g) => g.userColor);
    expect(await colors()).toEqual(["white", "black", null]);

    await saveUsernames({ chesscom: "", lichess: "emma" }, db);
    expect(await colors()).toEqual([null, null, "black"]);
  });

  it("keeps the user color of the games against the bot", async () => {
    await createGamesRepo(db).add({
      ...game("bot:1", "Moi", "Stockfish (Club ≈ 1600)"),
      platform: "bot",
      userColor: "white",
    });

    await saveUsernames({ chesscom: "alice", lichess: "" }, db);
    expect((await db.games.get("bot:1"))?.userColor).toBe("white");
  });
});
