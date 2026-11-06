import { describe, expect, it } from "vitest";
import { parsePosition } from "../position.ts";
import { findDoubleCheck } from "./doubleCheck.ts";

const doubleCheck = (fen: string) => findDoubleCheck(parsePosition(fen));

describe("findDoubleCheck", () => {
  it("finds a knight and rook double check", () => {
    // After Ne4-d6: the rook e1 and the knight d6 both check e8.
    expect(doubleCheck("4k3/8/3N4/8/8/8/8/4R1K1 b - - 0 1")).toEqual({
      type: "doubleCheck",
      king: { color: "black", role: "king", square: "e8" },
      checkers: [
        { color: "white", role: "rook", square: "e1" },
        { color: "white", role: "knight", square: "d6" },
      ],
    });
  });

  it("finds a bishop and rook double check", () => {
    // The bishop d5 and the rook g1 both check the king g8.
    expect(doubleCheck("6k1/8/8/3B4/8/8/8/6RK b - - 0 1")).toEqual({
      type: "doubleCheck",
      king: { color: "black", role: "king", square: "g8" },
      checkers: [
        { color: "white", role: "rook", square: "g1" },
        { color: "white", role: "bishop", square: "d5" },
      ],
    });
  });

  it("ignores a single check", () => {
    // Only the rook e1 checks e8.
    expect(doubleCheck("4k3/8/8/8/8/8/8/4R1K1 b - - 0 1")).toBeNull();
  });

  it("ignores a position without check", () => {
    // Initial position.
    expect(
      doubleCheck("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"),
    ).toBeNull();
  });
});
