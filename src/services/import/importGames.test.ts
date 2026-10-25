import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChessTrainerDb } from "../db/schema.ts";
import { importPgnSources } from "./importGames.ts";
import { saveUsernames } from "./usernames.ts";

const GAME_A = `[White "Alice"]
[Black "Bruno"]
[Date "2024.03.15"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

const GAME_B = `[White "Carla"]
[Black "Alice"]
[Date "2024.03.16"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1`;

const BROKEN = `[White "X"]
[Black "Y"]

1. e4 e4 *`;

let db: ChessTrainerDb;

beforeEach(() => {
  db = new ChessTrainerDb("test-import-games");
});

afterEach(async () => {
  await db.delete();
});

describe("importPgnSources", () => {
  it("stores games, counts duplicates and keeps the file of each error", async () => {
    await saveUsernames({ chesscom: "alice", lichess: "" }, db);
    const summary = await importPgnSources(
      [
        { text: `${GAME_A}\n\n${GAME_B}`, fileName: null },
        { text: `${GAME_B}\n\n${BROKEN}`, fileName: "mars.pgn" },
      ],
      db,
    );
    expect(summary.added).toBe(2);
    expect(summary.duplicates).toBe(1);
    expect(summary.errors).toEqual([
      expect.objectContaining({ index: 2, white: "X", fileName: "mars.pgn" }),
    ]);
    const colors = (await db.games.toArray()).map((g) => g.userColor).sort();
    expect(colors).toEqual(["black", "white"]);

    const again = await importPgnSources(
      [{ text: GAME_A, fileName: null }],
      db,
    );
    expect(again).toEqual({ added: 0, duplicates: 1, errors: [] });
  });
});
