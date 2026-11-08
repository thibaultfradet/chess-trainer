import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAnalysesRepo, type AnalysesRepo } from "./analysesRepo.ts";
import { createCoachTextsRepo, type CoachTextsRepo } from "./coachTextsRepo.ts";
import {
  createEvaluationsRepo,
  type EvaluationsRepo,
} from "./evaluationsRepo.ts";
import { createGamesRepo, type GamesRepo } from "./gamesRepo.ts";
import {
  ChessTrainerDb,
  type AnalysisRecord,
  type EvaluationRecord,
  type GameRecord,
} from "./schema.ts";
import { createSettingsRepo, type SettingsRepo } from "./settingsRepo.ts";

let dbCounter = 0;
let db: ChessTrainerDb;
let games: GamesRepo;
let settings: SettingsRepo;
let evaluations: EvaluationsRepo;
let analyses: AnalysesRepo;
let coachTexts: CoachTextsRepo;

beforeEach(() => {
  dbCounter += 1;
  db = new ChessTrainerDb(`test-${dbCounter}`);
  games = createGamesRepo(db);
  settings = createSettingsRepo(db);
  evaluations = createEvaluationsRepo(db);
  analyses = createAnalysesRepo(db);
  coachTexts = createCoachTextsRepo(db);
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

const FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const OTHER_FEN = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

function evaluation(fen: string, depth: number): EvaluationRecord {
  return {
    fen,
    depth,
    lines: [{ multipv: 1, depth, score: { kind: "cp", value: 20 }, pv: [] }],
  };
}

describe("evaluationsRepo", () => {
  it("finds nothing for an unknown position", async () => {
    await evaluations.put(evaluation(OTHER_FEN, 18));
    expect(await evaluations.findAtLeast(FEN, 18)).toBeUndefined();
  });

  it("finds an evaluation at the same depth", async () => {
    await evaluations.put(evaluation(FEN, 18));
    expect(await evaluations.findAtLeast(FEN, 18)).toEqual(evaluation(FEN, 18));
  });

  it("accepts a deeper evaluation and returns the deepest", async () => {
    await evaluations.put(evaluation(FEN, 22));
    await evaluations.put(evaluation(FEN, 20));
    await evaluations.put(evaluation(FEN, 14));
    expect((await evaluations.findAtLeast(FEN, 18))?.depth).toBe(22);
  });

  it("stores the position without its full move number", async () => {
    await evaluations.put(evaluation(FEN, 18));
    expect((await db.evaluations.toArray())[0]?.fen).toBe(
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0",
    );
  });

  it("finds a position at another move number, with the fen asked for", async () => {
    await evaluations.put(evaluation(FEN, 18));
    const later = FEN.replace(/ 1$/, " 9");
    expect(await evaluations.findAtLeast(later, 18)).toEqual(
      evaluation(later, 18),
    );
  });

  it("keeps positions with different half-move clocks apart", async () => {
    await evaluations.put(evaluation(FEN, 18));
    expect(
      await evaluations.findAtLeast(FEN.replace(/ 0 1$/, " 4 1"), 18),
    ).toBeUndefined();
  });

  it("ignores a shallower evaluation", async () => {
    await evaluations.put(evaluation(FEN, 14));
    expect(await evaluations.findAtLeast(FEN, 18)).toBeUndefined();
  });
});

describe("analysesRepo", () => {
  const analysis = (depth: number, algoVersion: number): AnalysisRecord => ({
    gameId: "pgn:a",
    depth,
    algoVersion,
    moves: [],
    players: {
      white: {
        accuracy: null,
        counts: {} as AnalysisRecord["players"]["white"]["counts"],
      },
      black: {
        accuracy: null,
        counts: {} as AnalysisRecord["players"]["black"]["counts"],
      },
    },
  });

  it("gets an analysis by game, depth and algorithm version", async () => {
    await analyses.put(analysis(18, 1));
    expect(await analyses.get("pgn:a", 18, 1)).toEqual(analysis(18, 1));
    expect(await analyses.get("pgn:a", 22, 1)).toBeUndefined();
    expect(await analyses.get("pgn:a", 18, 2)).toBeUndefined();
  });

  it("lists the accuracies at a depth and algorithm version", async () => {
    const accurate = analysis(18, 1);
    accurate.players.white.accuracy = 87.4;
    await analyses.put(accurate);
    await analyses.put({ ...analysis(22, 1), gameId: "pgn:b" });
    await analyses.put({ ...analysis(18, 2), gameId: "pgn:c" });
    expect(await analyses.accuracies(18, 1)).toEqual(
      new Map([["pgn:a", { white: 87.4, black: null }]]),
    );
  });
});

describe("coachTextsRepo", () => {
  it("gets an explanation by game, ply and model", async () => {
    await coachTexts.put({
      gameId: "pgn:a",
      ply: 12,
      model: "qwen3:8b",
      text: "Ton fou reste en prise.",
    });
    expect(await coachTexts.get("pgn:a", 12, "qwen3:8b")).toBe(
      "Ton fou reste en prise.",
    );
    expect(await coachTexts.get("pgn:a", 12, "gemma3:12b")).toBeUndefined();
    expect(await coachTexts.get("pgn:a", 13, "qwen3:8b")).toBeUndefined();
    expect(await coachTexts.get("pgn:b", 12, "qwen3:8b")).toBeUndefined();
  });
});
