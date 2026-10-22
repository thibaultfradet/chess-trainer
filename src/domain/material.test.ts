import { describe, expect, it } from "vitest";
import { INITIAL_FEN } from "chessops/fen";
import {
  materialBalance,
  materialBalanceAlongLine,
  materialCount,
  PIECE_VALUES,
} from "./material.ts";
import { parsePosition } from "./position.ts";

describe("PIECE_VALUES", () => {
  it("uses P=1, N=B=3, R=5, Q=9", () => {
    expect(PIECE_VALUES).toEqual({
      pawn: 1,
      knight: 3,
      bishop: 3,
      rook: 5,
      queen: 9,
      king: 0,
    });
  });
});

describe("materialCount and materialBalance", () => {
  it("counts 39 points per side in the initial position", () => {
    const { board } = parsePosition(INITIAL_FEN);
    expect(materialCount(board, "white")).toBe(39);
    expect(materialCount(board, "black")).toBe(39);
    expect(materialBalance(board, "white")).toBe(0);
  });

  it("gives the balance from the point of view of each side", () => {
    // White has K+R+N+P, Black has K+R+P: White is up a knight.
    const { board } = parsePosition("4k3/p7/8/8/8/8/P7/R2NK2r w - - 0 1");
    expect(materialCount(board, "white")).toBe(9);
    expect(materialCount(board, "black")).toBe(6);
    expect(materialBalance(board, "white")).toBe(3);
    expect(materialBalance(board, "black")).toBe(-3);
  });
});

describe("materialBalanceAlongLine", () => {
  it("tracks the balance after each UCI move", () => {
    // 1.e4 d5 2.exd5 Qxd5
    expect(
      materialBalanceAlongLine(
        INITIAL_FEN,
        ["e2e4", "d7d5", "e4d5", "d8d5"],
        "white",
      ),
    ).toEqual([0, 0, 0, 1, 0]);
  });

  it("counts a promotion with the promoted piece", () => {
    // a7a8q: the pawn (1) becomes a queen (9).
    expect(
      materialBalanceAlongLine(
        "4k3/P7/8/8/8/8/8/4K3 w - - 0 1",
        ["a7a8q"],
        "white",
      ),
    ).toEqual([1, 9]);
  });

  it("accepts both castling notations", () => {
    const fen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    expect(materialBalanceAlongLine(fen, ["e1g1"], "white")).toEqual([0, 0]);
    expect(materialBalanceAlongLine(fen, ["e1h1"], "white")).toEqual([0, 0]);
  });

  it("throws on an illegal or invalid move", () => {
    expect(() =>
      materialBalanceAlongLine(INITIAL_FEN, ["e2e5"], "white"),
    ).toThrow(/Illegal move/);
    expect(() =>
      materialBalanceAlongLine(INITIAL_FEN, ["zz"], "white"),
    ).toThrow(/Invalid UCI/);
  });
});
