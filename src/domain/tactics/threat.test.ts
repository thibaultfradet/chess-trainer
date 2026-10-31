import { describe, expect, it } from "vitest";
import { nullMoveFen } from "./threat.ts";

describe("nullMoveFen", () => {
  it("gives the turn to Black and drops the en passant square", () => {
    // After 1. e4 d5 2. e5 f5, White passes instead of exf6.
    expect(
      nullMoveFen(
        "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3",
      ),
    ).toBe("rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3");
  });

  it("gives the turn to White in the next move", () => {
    // After 1. e4, Black passes.
    expect(
      nullMoveFen("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"),
    ).toBe("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2");
  });

  it("cannot pass in check", () => {
    // The rook e1 checks the black king.
    expect(nullMoveFen("4k3/8/8/8/8/8/8/4R1K1 b - - 0 1")).toBeNull();
  });
});
