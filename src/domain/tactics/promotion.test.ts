import { describe, expect, it } from "vitest";
import { findPromotionThreats } from "./promotion.ts";
import { boardOf } from "./testUtils.ts";

const threats = (fen: string, side: "white" | "black") =>
  findPromotionThreats(boardOf(fen), side);

describe("findPromotionThreats", () => {
  it("finds a pawn on the seventh rank with a free square", () => {
    // b7-b8 is free.
    expect(threats("4k3/1P6/8/8/8/8/8/4K3 w - - 0 1", "white")).toEqual([
      {
        type: "promotionThreat",
        pawn: { color: "white", role: "pawn", square: "b7" },
        squares: ["b8"],
      },
    ]);
  });

  it("finds a blocked black pawn that can capture", () => {
    // d2-d1 is blocked by the bishop, but ...dxc1 takes the rook.
    expect(threats("4k3/8/8/8/8/8/3p4/2RB3K w - - 0 1", "black")).toEqual([
      {
        type: "promotionThreat",
        pawn: { color: "black", role: "pawn", square: "d2" },
        squares: ["c1"],
      },
    ]);
  });

  it("ignores a blocked pawn without capture", () => {
    // b8 is taken by the knight, a8 and c8 are empty.
    expect(threats("1n2k3/1P6/8/8/8/8/8/4K3 w - - 0 1", "white")).toEqual([]);
  });

  it("ignores a pawn further back", () => {
    // The pawn b6 is two steps away; the pawn b2 is White's second rank.
    expect(threats("4k3/8/1P6/8/8/8/1P6/4K3 w - - 0 1", "white")).toEqual([]);
  });
});
