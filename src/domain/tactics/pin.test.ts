import { describe, expect, it } from "vitest";
import { findPins } from "./pin.ts";
import { boardOf } from "./testUtils.ts";

const pins = (fen: string, side: "white" | "black") =>
  findPins(boardOf(fen), side);

describe("findPins", () => {
  it("finds an absolute pin", () => {
    // The bishop b5 pins the knight c6 to the king e8.
    expect(pins("4k3/8/2n5/1B6/8/8/8/4K3 b - - 0 1", "white")).toEqual([
      {
        type: "pin",
        kind: "absolute",
        pinner: { color: "white", role: "bishop", square: "b5" },
        pinned: { color: "black", role: "knight", square: "c6" },
        target: { color: "black", role: "king", square: "e8" },
      },
    ]);
  });

  it("finds a relative pin", () => {
    // The rook e1 pins the knight e5 to the queen e8, worth more.
    expect(pins("4q1k1/8/8/4n3/8/8/8/4R1K1 b - - 0 1", "white")).toEqual([
      {
        type: "pin",
        kind: "relative",
        pinner: { color: "white", role: "rook", square: "e1" },
        pinned: { color: "black", role: "knight", square: "e5" },
        target: { color: "black", role: "queen", square: "e8" },
      },
    ]);
  });

  it("works for Black", () => {
    // The queen a5 pins the knight c3 to the king e1 along the diagonal.
    expect(pins("4k3/8/8/q7/8/2N5/8/4K3 w - - 0 1", "black")).toEqual([
      {
        type: "pin",
        kind: "absolute",
        pinner: { color: "black", role: "queen", square: "a5" },
        pinned: { color: "white", role: "knight", square: "c3" },
        target: { color: "white", role: "king", square: "e1" },
      },
    ]);
  });

  it("ignores a piece of lesser value behind (a skewer)", () => {
    // The rook e1 aims at the queen e5 with the knight e8 behind it.
    expect(pins("4n1k1/8/8/4q3/8/8/8/4R1K1 b - - 0 1", "white")).toEqual([]);
  });

  it("needs a single piece in between", () => {
    // The bishop b5 aims at the king e8 through c6 and d7.
    expect(pins("4k3/3p4/2n5/1B6/8/8/8/4K3 b - - 0 1", "white")).toEqual([]);
  });

  it("ignores lines the slider cannot use", () => {
    // A rook on b5 does not move along the b5-e8 diagonal.
    expect(pins("4k3/8/2n5/1R6/8/8/8/4K3 b - - 0 1", "white")).toEqual([]);
  });
});
