import { describe, expect, it } from "vitest";
import { findOverloads } from "./overload.ts";
import { boardOf } from "./testUtils.ts";

const overloads = (fen: string, side: "white" | "black") =>
  findOverloads(boardOf(fen), side);

describe("findOverloads", () => {
  it("finds a rook defending two attacked pieces alone", () => {
    // The rook d8 alone defends the knight d5 (attacked by Rd1) and the
    // bishop f8 (attacked by Rf1).
    expect(overloads("3r1b1k/8/8/3n4/8/8/8/3R1RK1 w - - 0 1", "white")).toEqual(
      [
        {
          type: "overload",
          defender: { color: "black", role: "rook", square: "d8" },
          defended: [
            { color: "black", role: "knight", square: "d5" },
            { color: "black", role: "bishop", square: "f8" },
          ],
        },
      ],
    );
  });

  it("finds a knight defending two attacked pawns alone", () => {
    // The knight f6 alone defends d5 and h5, both attacked by Bf3.
    expect(overloads("k7/8/5n2/3p3p/8/5B2/8/K7 w - - 0 1", "white")).toEqual([
      {
        type: "overload",
        defender: { color: "black", role: "knight", square: "f6" },
        defended: [
          { color: "black", role: "pawn", square: "d5" },
          { color: "black", role: "pawn", square: "h5" },
        ],
      },
    ]);
  });

  it("ignores a piece with a second defender", () => {
    // e6 also defends d5: the knight f6 is the only defender of h5 alone.
    expect(overloads("k7/8/4pn2/3p3p/8/5B2/8/K7 w - - 0 1", "white")).toEqual(
      [],
    );
  });

  it("ignores defended pieces that are not attacked", () => {
    // Same rook d8 on d5 and f8, but no white rook attacks them.
    expect(overloads("3r1b1k/8/8/3n4/8/8/8/6K1 w - - 0 1", "white")).toEqual(
      [],
    );
  });
});
