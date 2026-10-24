import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createGamesRepo, type GamesRepo } from "../db/gamesRepo.ts";
import { ChessTrainerDb } from "../db/schema.ts";
import { importPgn } from "./pgn.ts";

const PGN = `[White "Alice"]
[Black "Bruno"]
[Date "2024.03.15"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0

[White "Carla"]
[Black "Alice"]
[Date "2024.03.16"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1

[White "Denis"]
[Black "Emma"]
[Date "2024.03.17"]
[Result "1/2-1/2"]

1. d4 d5 2. c4 e6 1/2-1/2`;

let db: ChessTrainerDb;
let games: GamesRepo;

beforeEach(() => {
  db = new ChessTrainerDb("test-pgn-dedup");
  games = createGamesRepo(db);
});

afterEach(async () => {
  await db.delete();
});

describe("PGN import deduplication", () => {
  it("does not create duplicates when the same PGN is imported twice", async () => {
    const first = await importPgn(PGN, ["alice"]);
    expect(await games.bulkAdd(first.games)).toEqual({
      added: 3,
      duplicates: 0,
    });

    const second = await importPgn(PGN.replace(/\n\n1\./g, "\n\n1. "), []);
    expect(await games.bulkAdd(second.games)).toEqual({
      added: 0,
      duplicates: 3,
    });
    expect(await db.games.count()).toBe(3);
  });
});
