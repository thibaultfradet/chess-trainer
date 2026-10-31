import { describe, expect, it } from "vitest";
import { findDiscoveredAttacks } from "./discovered.ts";
import { positionAndMove } from "./testUtils.ts";

function discovered(fen: string, uci: string) {
  const { pos, move } = positionAndMove(fen, uci);
  return findDiscoveredAttacks(pos, move);
}

describe("findDiscoveredAttacks", () => {
  it("finds a discovered check", () => {
    // Ne4-c5 unmasks the rook e1 on the king e8.
    expect(discovered("4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1", "e4c5")).toEqual([
      {
        type: "discoveredAttack",
        check: true,
        moved: { color: "white", role: "knight", square: "c5" },
        attacker: { color: "white", role: "rook", square: "e1" },
        target: { color: "black", role: "king", square: "e8" },
      },
    ]);
  });

  it("finds a discovered attack on the queen", () => {
    // Nd3-b4 unmasks the bishop b1 on the queen g6, worth more.
    expect(discovered("6k1/8/6q1/8/8/3N4/8/1B5K w - - 0 1", "d3b4")).toEqual([
      {
        type: "discoveredAttack",
        check: false,
        moved: { color: "white", role: "knight", square: "b4" },
        attacker: { color: "white", role: "bishop", square: "b1" },
        target: { color: "black", role: "queen", square: "g6" },
      },
    ]);
  });

  it("works for Black", () => {
    // ...Bd4-c5 unmasks the rook d8 on the queen d1.
    expect(discovered("3r2k1/8/8/8/3b4/8/8/3Q3K b - - 0 1", "d4c5")).toEqual([
      {
        type: "discoveredAttack",
        check: false,
        moved: { color: "black", role: "bishop", square: "c5" },
        attacker: { color: "black", role: "rook", square: "d8" },
        target: { color: "white", role: "queen", square: "d1" },
      },
    ]);
  });

  it("ignores an unprofitable target", () => {
    // Nd3-b4 unmasks the bishop b1 on the knight g6, defended by h7.
    expect(discovered("6k1/7p/6n1/8/8/3N4/8/1B4K1 w - - 0 1", "d3b4")).toEqual(
      [],
    );
  });

  it("ignores a piece that stays on the line", () => {
    // Re3-e5 still masks the rook e1 from the pawn e7.
    expect(discovered("4k3/4p3/8/8/8/4R3/8/4R1K1 w - - 0 1", "e3e5")).toEqual(
      [],
    );
  });
});
