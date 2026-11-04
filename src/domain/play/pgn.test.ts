import { describe, expect, it } from "vitest";
import { readMainline } from "../../services/import/pgn.ts";
import { botGamePgn, pgnDate, type BotGameHeaders } from "./pgn.ts";

const HEADERS: BotGameHeaders = {
  event: "Partie contre le bot",
  date: "2026.10.24",
  white: "Moi",
  black: "Stockfish (Club ≈ 1600)",
  result: "0-1",
  timeControl: "180+2",
};

const FOOLS_MATE = ["f2f3", "e7e5", "g2g4", "d8h4"];

describe("botGamePgn", () => {
  it("writes the headers, the moves in SAN and the result", () => {
    expect(botGamePgn(HEADERS, FOOLS_MATE)).toBe(
      [
        '[Event "Partie contre le bot"]',
        '[Date "2026.10.24"]',
        '[White "Moi"]',
        '[Black "Stockfish (Club ≈ 1600)"]',
        '[Result "0-1"]',
        '[TimeControl "180+2"]',
        "",
        "1. f3 e5 2. g4 Qh4# 0-1",
        "",
      ].join("\n"),
    );
  });

  it("is read back by the analysis, castling included", () => {
    const moves = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "e1g1"];
    const pgn = botGamePgn({ ...HEADERS, result: "1/2-1/2" }, moves);
    expect(readMainline(pgn).moves).toEqual(moves);
  });

  it("rejects an illegal move", () => {
    expect(() => botGamePgn(HEADERS, ["e2e5"])).toThrow();
  });
});

describe("pgnDate", () => {
  it("writes the local date with dots", () => {
    expect(pgnDate(new Date(2026, 9, 24, 23, 59))).toBe("2026.10.24");
    expect(pgnDate(new Date(2027, 0, 5))).toBe("2027.01.05");
  });
});
