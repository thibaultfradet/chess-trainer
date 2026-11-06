import { describe, expect, it } from "vitest";
import { boardOf } from "./testUtils.ts";
import { findUndefendedPieces } from "./undefended.ts";

const undefended = (fen: string, owner: "white" | "black") =>
  findUndefendedPieces(boardOf(fen), owner);

describe("findUndefendedPieces", () => {
  it("finds a lone knight, even when nothing attacks it", () => {
    // The black knight c6 is defended by no piece.
    expect(undefended("4k3/8/2n5/8/8/8/8/4K3 w - - 0 1", "black")).toEqual([
      {
        type: "undefended",
        piece: { color: "black", role: "knight", square: "c6" },
      },
    ]);
  });

  it("finds a rook out of reach of its king", () => {
    // The black rook a8: the king e8 does not reach it.
    expect(undefended("r3k3/8/8/8/8/8/8/4K3 w - - 0 1", "black")).toEqual([
      {
        type: "undefended",
        piece: { color: "black", role: "rook", square: "a8" },
      },
    ]);
  });

  it("ignores a defended piece", () => {
    // The black knight c6 is defended by the pawn b7 (pawns are not
    // reported themselves).
    expect(undefended("4k3/1p6/2n5/8/8/8/8/4K3 w - - 0 1", "black")).toEqual(
      [],
    );
  });

  it("ignores pawns and the king", () => {
    // The black pawn d5 and the black king are defended by no piece.
    expect(undefended("4k3/8/8/3p4/8/8/8/4K3 w - - 0 1", "black")).toEqual([]);
  });
});
