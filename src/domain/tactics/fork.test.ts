import { describe, expect, it } from "vitest";
import { findForks } from "./fork.ts";
import { boardOf } from "./testUtils.ts";

const forks = (fen: string, side: "white" | "black") =>
  findForks(boardOf(fen), side);

describe("findForks", () => {
  it("finds a knight fork of the king and a rook", () => {
    // The knight c7 attacks the king e8 and the rook a8 (worth more).
    expect(forks("r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1", "white")).toEqual([
      {
        type: "fork",
        attacker: { color: "white", role: "knight", square: "c7" },
        targets: [
          { color: "black", role: "rook", square: "a8" },
          { color: "black", role: "king", square: "e8" },
        ],
      },
    ]);
  });

  it("finds a pawn fork of two knights", () => {
    // The pawn d5 attacks the knights c6 and e6, both worth more.
    expect(forks("4k3/8/2n1n3/3P4/8/8/8/4K3 b - - 0 1", "white")).toEqual([
      {
        type: "fork",
        attacker: { color: "white", role: "pawn", square: "d5" },
        targets: [
          { color: "black", role: "knight", square: "c6" },
          { color: "black", role: "knight", square: "e6" },
        ],
      },
    ]);
  });

  it("counts pieces of the same value when they are en prise", () => {
    // The bishop d4 attacks the knights b6 and f6, both undefended.
    expect(forks("4k3/8/1n3n2/8/3B4/8/8/4K3 b - - 0 1", "white")).toEqual([
      {
        type: "fork",
        attacker: { color: "white", role: "bishop", square: "d4" },
        targets: [
          { color: "black", role: "knight", square: "b6" },
          { color: "black", role: "knight", square: "f6" },
        ],
      },
    ]);
  });

  it("works for Black", () => {
    // The knight d3 attacks the king e1 and the rook b2, worth more.
    expect(forks("4k3/8/8/8/8/3n4/1R6/4K3 w - - 0 1", "black")).toEqual([
      {
        type: "fork",
        attacker: { color: "black", role: "knight", square: "d3" },
        targets: [
          { color: "white", role: "king", square: "e1" },
          { color: "white", role: "rook", square: "b2" },
        ],
      },
    ]);
  });

  it("ignores defended pieces of the same value", () => {
    // Same bishop attack on b6 and f6, but a7 and g7 defend the knights:
    // neither capture wins material.
    expect(forks("4k3/p5p1/1n3n2/8/3B4/8/8/4K3 b - - 0 1", "white")).toEqual(
      [],
    );
  });

  it("needs two profitable targets", () => {
    // The knight c7 only checks the king e8.
    expect(forks("4k3/2N5/8/8/8/8/8/4K3 b - - 0 1", "white")).toEqual([]);
  });
});
