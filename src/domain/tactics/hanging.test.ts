import { describe, expect, it } from "vitest";
import { findHangingPieces } from "./hanging.ts";
import { boardOf } from "./testUtils.ts";

const hanging = (fen: string, owner: "white" | "black") =>
  findHangingPieces(boardOf(fen), owner);

describe("findHangingPieces", () => {
  it("finds an undefended attacked piece", () => {
    // The black bishop d5 is attacked by the pawn e4 and not defended.
    expect(hanging("4k3/8/8/3b4/4P3/8/8/4K3 w - - 0 1", "black")).toEqual([
      {
        type: "hanging",
        piece: { color: "black", role: "bishop", square: "d5" },
        loss: 3,
      },
    ]);
  });

  it("finds a defended piece attacked by a lesser piece", () => {
    // The black rook d5, defended by e6, is attacked by the knight e3:
    // Nxd5 exd5 wins the exchange (5 − 3).
    expect(hanging("4k3/8/4p3/3r4/8/4N3/8/4K3 w - - 0 1", "black")).toEqual([
      {
        type: "hanging",
        piece: { color: "black", role: "rook", square: "d5" },
        loss: 2,
      },
    ]);
  });

  it("works for White", () => {
    // The white knight f3 is attacked by the black pawn g4 and not
    // defended.
    expect(hanging("4k3/8/8/8/6p1/5N2/8/4K3 b - - 0 1", "white")).toEqual([
      {
        type: "hanging",
        piece: { color: "white", role: "knight", square: "f3" },
        loss: 3,
      },
    ]);
  });

  it("ignores a defended piece attacked by a piece of the same value or more", () => {
    // The black knight d5, defended by e6, is attacked by the rook d1:
    // Rxd5 exd5 loses the exchange.
    expect(hanging("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1", "black")).toEqual([]);
  });

  it("ignores an undefended piece that is not attacked", () => {
    // The black bishop d5 is alone, but nothing attacks it.
    expect(hanging("4k3/8/8/3b4/8/8/8/4K3 w - - 0 1", "black")).toEqual([]);
  });

  it("never reports the king", () => {
    // The rook e1 checks the black king e8: a king is never en prise.
    expect(hanging("4k3/8/8/8/8/8/8/4R1K1 b - - 0 1", "black")).toEqual([]);
  });
});
