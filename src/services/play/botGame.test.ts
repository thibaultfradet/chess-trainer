import { describe, expect, it } from "vitest";
import { readMainline } from "../import/pgn.ts";
import {
  botGameId,
  botGameRecord,
  botPlayerName,
  userPlayerName,
  type FinishedBotGame,
} from "./botGame.ts";

const STARTED_AT = new Date(2026, 9, 24, 15, 30).getTime();

const GAME: FinishedBotGame = {
  id: "bot:1234",
  tier: "elo1200",
  userColor: "white",
  userName: "alice",
  timeControl: "3+2",
  startedAt: STARTED_AT,
  moves: ["f2f3", "e7e5", "g2g4", "d8h4"],
  end: { winner: "black", cause: "checkmate" },
  hintsUsed: 2,
  undosUsed: 1,
};

describe("player names", () => {
  it("prefers the Lichess username, then Chess.com, then « Moi »", () => {
    expect(userPlayerName({ lichess: "lia", chesscom: "carl" })).toBe("lia");
    expect(userPlayerName({ lichess: " ", chesscom: " carl " })).toBe("carl");
    expect(userPlayerName({ lichess: "", chesscom: "" })).toBe("Moi");
  });

  it("names the bot after its tier", () => {
    expect(botPlayerName("elo1200")).toBe("Bot ≈ 1200 (Lichess)");
    expect(botPlayerName("elo2200")).toBe("Bot ≈ 2200 (Lichess)");
    expect(botPlayerName("maximum")).toBe("Stockfish (Maximum)");
  });

  it("prefixes the game id", () => {
    expect(botGameId("1234")).toBe("bot:1234");
  });
});

describe("botGameRecord", () => {
  it("records a game played with White", () => {
    const record = botGameRecord(GAME);
    expect(record).toEqual({
      id: "bot:1234",
      platform: "bot",
      white: "alice",
      black: "Bot ≈ 1200 (Lichess)",
      whiteElo: null,
      blackElo: null,
      result: "0-1",
      playedAt: STARTED_AT,
      timeControl: "180+2",
      timeClass: "blitz",
      userColor: "white",
      pgn: [
        '[Event "Partie contre le bot"]',
        '[Date "2026.10.24"]',
        '[White "alice"]',
        '[Black "Bot ≈ 1200 (Lichess)"]',
        '[Result "0-1"]',
        '[TimeControl "180+2"]',
        "",
        "1. f3 e5 2. g4 Qh4# 0-1",
        "",
      ].join("\n"),
      hintsUsed: 2,
      undosUsed: 1,
    });
    expect(readMainline(record.pgn).moves).toEqual(GAME.moves);
  });

  it("puts the user on the Black side", () => {
    const record = botGameRecord({ ...GAME, userColor: "black" });
    expect(record.white).toBe("Bot ≈ 1200 (Lichess)");
    expect(record.black).toBe("alice");
    expect(record.userColor).toBe("black");
  });

  it("has no time class without a clock", () => {
    const record = botGameRecord({ ...GAME, timeControl: "none" });
    expect(record.timeControl).toBe("-");
    expect(record.timeClass).toBeNull();
    expect(record.pgn).toContain('[TimeControl "-"]');
  });

  it("derives the time class of each cadence as the import does", () => {
    const timeClass = (timeControl: FinishedBotGame["timeControl"]) =>
      botGameRecord({ ...GAME, timeControl }).timeClass;
    expect(timeClass("3+2")).toBe("blitz");
    expect(timeClass("5+0")).toBe("blitz");
    expect(timeClass("10+0")).toBe("rapid");
    expect(timeClass("15+10")).toBe("rapid");
    expect(timeClass("30+0")).toBe("classical");
  });

  it("writes the result of a draw", () => {
    const record = botGameRecord({
      ...GAME,
      end: { winner: null, cause: "repetition" },
    });
    expect(record.result).toBe("1/2-1/2");
  });
});
