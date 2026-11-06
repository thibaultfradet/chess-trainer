import { describe, expect, it } from "vitest";
import { findMoveMotifs } from "./index.ts";
import { positionAndMove } from "./testUtils.ts";

function motifs(fen: string, uci: string) {
  const { pos, move } = positionAndMove(fen, uci);
  return findMoveMotifs(pos, move);
}

describe("findMoveMotifs", () => {
  it("reports the motifs created by a knight fork", () => {
    // Nb5-c7+ forks the king e8 and the rook a8, which is en prise and
    // undefended.
    const rook = { color: "black", role: "rook", square: "a8" } as const;
    expect(motifs("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1", "b5c7")).toEqual([
      { type: "hanging", piece: rook, loss: 5 },
      { type: "undefended", piece: rook },
      {
        type: "fork",
        attacker: { color: "white", role: "knight", square: "c7" },
        targets: [rook, { color: "black", role: "king", square: "e8" }],
      },
    ]);
  });

  it("reports a discovered double check", () => {
    // Ne4-d6+: the knight and the rook e1 both check the king e8.
    expect(
      motifs("4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1", "e4d6").map((m) => m.type),
    ).toEqual(["discoveredAttack", "doubleCheck"]);
  });

  it("does not report a motif that stood before the move", () => {
    // The pin of the knight c6 by Bb5 stands before Ke1-d2.
    expect(motifs("4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1", "e1d2")).toEqual([]);
  });

  it("does not report an undefended piece nothing aims at", () => {
    // The knight c6 is undefended, but Ke1-d2 does not aim at it.
    expect(motifs("4k3/8/2n5/8/8/8/8/4K3 w - - 0 1", "e1d2")).toEqual([]);
  });
});
