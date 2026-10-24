import { describe, expect, it } from "vitest";
import { INITIAL_FEN } from "chessops/fen";
import { parseSquare } from "chessops";
import {
  fenToEpd,
  parseLegalUci,
  parsePosition,
  toStandardUci,
} from "./position.ts";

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

describe("toStandardUci", () => {
  const castlingFen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
  const move = (from: string, to: string, promotion?: "queen" | "knight") => ({
    from: parseSquare(from)!,
    to: parseSquare(to)!,
    promotion,
  });

  it("writes castling king to destination square", () => {
    const pos = parsePosition(castlingFen);
    expect(toStandardUci(pos, move("e1", "h1"))).toBe("e1g1");
    expect(toStandardUci(pos, move("e1", "g1"))).toBe("e1g1");
    expect(toStandardUci(pos, move("e1", "a1"))).toBe("e1c1");
    expect(toStandardUci(pos, move("e1", "c1"))).toBe("e1c1");
  });

  it("keeps other moves unchanged, promotion included", () => {
    expect(toStandardUci(parsePosition(castlingFen), move("e1", "f1"))).toBe(
      "e1f1",
    );
    const promo = parsePosition("8/P6k/8/8/8/8/8/K7 w - - 0 1");
    expect(toStandardUci(promo, move("a7", "a8", "knight"))).toBe("a7a8n");
  });
});
