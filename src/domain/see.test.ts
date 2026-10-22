import { describe, expect, it } from "vitest";
import { parseSquare } from "chessops";
import type { SquareName } from "chessops";
import { parseLegalUci, parsePosition } from "./position.ts";
import { attackersTo, seeCapture, seeMove } from "./see.ts";

function see(fen: string, uci: string): number {
  const pos = parsePosition(fen);
  return seeMove(pos, parseLegalUci(pos, uci));
}

function capture(fen: string, square: SquareName, by: "white" | "black") {
  return seeCapture(parsePosition(fen).board, parseSquare(square), by);
}

describe("seeMove", () => {
  it("wins an undefended piece", () => {
    // Rd1xd5: the black knight on d5 is not defended. +3.
    expect(see("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", "d1d5")).toBe(3);
  });

  it("loses a knight for a defended pawn", () => {
    // Ne3xd5 e6xd5: +1 − 3 = −2.
    expect(see("4k3/8/4p3/3p4/8/4N3/8/4K3 w - - 0 1", "e3d5")).toBe(-2);
  });

  it("evaluates an even trade to 0", () => {
    // Bg2xd5 e6xd5: +3 − 3 = 0.
    expect(see("4k3/8/4p3/3n4/8/8/6B1/4K3 w - - 0 1", "g2d5")).toBe(0);
  });

  it("counts the attacker's x-ray (doubled rooks)", () => {
    // Re2xe5 Re8xe5 Re1xe5: the rook on e1 joins through e2. +1.
    expect(see("4r1k1/8/8/4p3/8/8/4R3/4R1K1 w - - 0 1", "e2e5")).toBe(1);
    // Same without the rook on e1: Re2xe5 Re8xe5 loses the exchange. −4.
    expect(see("4r1k1/8/8/4p3/8/8/4R3/6K1 w - - 0 1", "e2e5")).toBe(-4);
  });

  it("counts the defender's x-ray (queen behind a bishop)", () => {
    // Nf4xd5 Bc6xd5 Rd1xd5 Qb7xd5: the queen joins through c6.
    // White: +1 − 3 + 3 − 5 → stops before Rxd5: +1 − 3 = −2.
    expect(see("7k/1q6/2b5/3p4/5N2/8/8/3R3K w - - 0 1", "f4d5")).toBe(-2);
  });

  it("does not let the king recapture on a defended square", () => {
    // Qf3xf7+: Kg8xf7 is impossible, the bishop on c4 defends f7. +1.
    expect(see("6k1/5p2/8/8/2B5/5Q2/8/6K1 w - - 0 1", "f3f7")).toBe(1);
    // Without the bishop, Kg8xf7 wins the queen: +1 − 9 = −8.
    expect(see("6k1/5p2/8/8/8/5Q2/8/6K1 w - - 0 1", "f3f7")).toBe(-8);
  });

  it("evaluates a quiet move to an attacked square (sacrifice)", () => {
    // Nc3-d5 e6xd5: −3.
    expect(see("4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1", "c3d5")).toBe(-3);
    // Nc3-b5 is safe: 0.
    expect(see("4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1", "c3b5")).toBe(0);
  });

  it("takes the least valuable attacker first", () => {
    // Rook d5 defended by e6, attacked by c4 and the queen d1.
    const fen = "4k3/8/4p3/3r4/2P5/8/8/3QK3 w - - 0 1";
    // c4xd5 e6xd5 Qxd5: +5 − 1 + 1 = +5.
    expect(see(fen, "c4d5")).toBe(5);
    // Qd1xd5 e6xd5 c4xd5: +5 − 9 + 1 = −3.
    expect(see(fen, "d1d5")).toBe(-3);
    expect(capture(fen, "d5", "white")).toBe(5);
  });

  it("handles promotions", () => {
    // b7-b8=Q Ra8xb8: the pawn is lost, +8 − 9 = −1.
    expect(see("r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1", "b7b8q")).toBe(-1);
    // b7xa8=Q: +5 (rook) + 8 (promotion), no recapture.
    expect(see("r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1", "b7a8q")).toBe(13);
    // Free promotion square: +8.
    expect(see("4k3/1P6/8/8/8/8/8/4K3 w - - 0 1", "b7b8q")).toBe(8);
  });

  it("handles en passant captures", () => {
    // e5xd6 e.p. wins the d5 pawn: +1.
    expect(see("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5d6")).toBe(1);
    // With the black king on c7, Kxd6 recaptures: 0.
    expect(see("8/2k5/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5d6")).toBe(0);
  });

  it("gives 0 for castling", () => {
    expect(see("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1g1")).toBe(0);
  });

  it("works for Black", () => {
    // Nf6xe4 d3xe4: +1 − 3 = −2.
    expect(see("4k3/8/5n2/8/4P3/3P4/8/4K3 b - - 0 1", "f6e4")).toBe(-2);
  });
});

describe("seeCapture", () => {
  it("measures a hanging piece", () => {
    // The bishop on d5 is attacked by e4 and not defended: 3.
    expect(capture("4k3/8/8/3b4/4P3/8/8/4K3 w - - 0 1", "d5", "white")).toBe(3);
  });

  it("gives 0 when no capture pays off", () => {
    // Rd1xd5 e6xd5 would lose the exchange: 0.
    expect(capture("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1", "d5", "white")).toBe(
      0,
    );
  });

  it("measures a defended piece attacked by a lesser piece", () => {
    // Ne3xd5 e6xd5: +5 − 3 = 2.
    expect(capture("4k3/8/4p3/3r4/8/4N3/8/4K3 w - - 0 1", "d5", "white")).toBe(
      2,
    );
  });

  it("gives 0 for an empty square, an own piece or a king", () => {
    const fen = "4k3/8/4p3/3r4/8/4N3/8/4K3 w - - 0 1";
    expect(capture(fen, "a1", "white")).toBe(0);
    expect(capture(fen, "e3", "white")).toBe(0);
    expect(capture("4k3/8/8/8/8/8/8/4KR2 w - - 0 1", "e8", "white")).toBe(0);
  });
});

describe("attackersTo", () => {
  it("finds every attacker type and only those of the given color", () => {
    // d4 is attacked by white Pe3, Nb3, Bb2, Rd1, Qh4 and Ke5.
    const pos = parsePosition("4k3/8/8/4K3/7Q/1N2P3/1B6/3R4 w - - 0 1");
    const attackers = attackersTo(
      pos.board,
      parseSquare("d4"),
      "white",
      pos.board.occupied,
    );
    expect(attackers.size()).toBe(6);
    expect(
      attackersTo(
        pos.board,
        parseSquare("d4"),
        "black",
        pos.board.occupied,
      ).isEmpty(),
    ).toBe(true);
  });
});
