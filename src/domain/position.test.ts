import { describe, expect, it } from "vitest";
import { INITIAL_FEN } from "chessops/fen";
import { fenToEpd, parseLegalUci, parsePosition } from "./position.ts";

describe("fenToEpd", () => {
  it("drops the move counters", () => {
    expect(fenToEpd(INITIAL_FEN)).toBe(
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -",
    );
  });

  it("drops an en passant square without legal en passant capture", () => {
    expect(
      fenToEpd("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1"),
    ).toBe("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -");
  });

  it("keeps an en passant square when the capture is legal", () => {
    expect(
      fenToEpd("rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3"),
    ).toBe("rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3");
  });

  it("throws on an invalid FEN", () => {
    expect(() => fenToEpd("not a fen")).toThrow();
  });
});

describe("parseLegalUci", () => {
  it("returns castling in the chessops king-to-rook form", () => {
    const pos = parsePosition("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(parseLegalUci(pos, "e1g1")).toEqual(parseLegalUci(pos, "e1h1"));
    expect(parseLegalUci(pos, "e1c1")).toEqual(parseLegalUci(pos, "e1a1"));
  });

  it("rejects drops and illegal moves", () => {
    const pos = parsePosition(INITIAL_FEN);
    expect(() => parseLegalUci(pos, "Q@e4")).toThrow(/Invalid UCI/);
    expect(() => parseLegalUci(pos, "e1e2")).toThrow(/Illegal move/);
  });
});
