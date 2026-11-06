import { describe, expect, it } from "vitest";
import {
  lineMaterialGain,
  mateFor,
  nullMoveFen,
  playThreat,
  threatOutcome,
} from "./threat.ts";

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

describe("mateFor", () => {
  it("reads a mate for the given side", () => {
    expect(mateFor({ kind: "mate", value: 3 }, "white")).toBe(3);
    expect(mateFor({ kind: "mate", value: -2 }, "black")).toBe(2);
  });

  it("ignores a mate for the other side and centipawn scores", () => {
    expect(mateFor({ kind: "mate", value: 3 }, "black")).toBeNull();
    expect(mateFor({ kind: "cp", value: 900 }, "white")).toBeNull();
  });
});

// Black to move: the black queen d6 can take the undefended knight e5.
const HANGING_KNIGHT = "4k3/8/3q4/4N3/8/8/8/4K3 b - - 0 1";

describe("lineMaterialGain", () => {
  it("counts the material won over 4 half-moves", () => {
    // ...Qxe5+ Kd1 Qd5+ Kc1: Black wins the knight.
    expect(
      lineMaterialGain(
        HANGING_KNIGHT,
        ["d6e5", "e1d1", "e5d5", "d1c1"],
        "black",
      ),
    ).toBe(3);
  });

  it("stops after 4 half-moves", () => {
    // ...Qxe5+ Kd2 Kd8 Re1: +3 for Black; ...Qxe1+ comes at the 5th
    // half-move and is not counted.
    expect(
      lineMaterialGain(
        "4k3/8/3q4/4N3/8/8/8/4K2R b - - 0 1",
        ["d6e5", "e1d2", "e8d8", "h1e1", "e5e1"],
        "black",
      ),
    ).toBe(3);
  });
});

describe("threatOutcome", () => {
  it("accepts a gain of 2 points or more", () => {
    expect(threatOutcome(HANGING_KNIGHT, ["d6e5"], null, "black")).toEqual({
      gain: 3,
      mateIn: null,
    });
  });

  it("accepts a mate in 5 or less, whatever the material", () => {
    expect(threatOutcome(HANGING_KNIGHT, [], 5, "black")).toEqual({
      gain: 0,
      mateIn: 5,
    });
  });

  it("rejects a small gain and a longer mate", () => {
    // ...Qd6-d7: nothing won; a mate in 6 is too far.
    expect(threatOutcome(HANGING_KNIGHT, ["d6d7"], 6, "black")).toBeNull();
  });
});

describe("playThreat", () => {
  it("plays the threat after the move of the player", () => {
    expect(playThreat(HANGING_KNIGHT, "d6e5")).toBe(
      "4k3/8/8/4q3/8/8/8/4K3 w - - 0 2",
    );
  });

  it("returns null when the threat is no longer legal", () => {
    // The knight e5 blocks the diagonal: ...Qd6-h2 is illegal.
    expect(playThreat(HANGING_KNIGHT, "d6h2")).toBeNull();
  });
});
