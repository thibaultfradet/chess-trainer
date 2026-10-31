import { describe, expect, it } from "vitest";
import { findSkewers } from "./skewer.ts";
import { boardOf } from "./testUtils.ts";

const skewers = (fen: string, side: "white" | "black") =>
  findSkewers(boardOf(fen), side);

describe("findSkewers", () => {
  it("finds a skewer through the king in check", () => {
    // The rook a8 checks the king d8, with the rook h8 behind it.
    expect(skewers("R2k3r/8/8/8/8/8/8/6K1 b - - 0 1", "white")).toEqual([
      {
        type: "skewer",
        attacker: { color: "white", role: "rook", square: "a8" },
        front: { color: "black", role: "king", square: "d8" },
        back: { color: "black", role: "rook", square: "h8" },
      },
    ]);
  });

  it("finds a skewer of the queen to a rook", () => {
    // The bishop a1 attacks the queen d4, with the rook g7 behind it.
    expect(skewers("6k1/6r1/8/8/3q4/8/7K/B7 b - - 0 1", "white")).toEqual([
      {
        type: "skewer",
        attacker: { color: "white", role: "bishop", square: "a1" },
        front: { color: "black", role: "queen", square: "d4" },
        back: { color: "black", role: "rook", square: "g7" },
      },
    ]);
  });

  it("ignores pieces of the same value", () => {
    // The bishop a1 aims at the rook d4 with the rook g7 behind it.
    expect(skewers("6k1/6r1/8/8/3r4/8/7K/B7 b - - 0 1", "white")).toEqual([]);
  });

  it("ignores a front piece worth less (a pin)", () => {
    // The rook e1 aims at the knight e5 with the queen e8 behind it.
    expect(skewers("4q1k1/8/8/4n3/8/8/8/4R1K1 b - - 0 1", "white")).toEqual([]);
  });
});
