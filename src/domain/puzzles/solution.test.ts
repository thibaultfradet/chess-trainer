import { describe, expect, it } from "vitest";
import {
  fenAfterMove,
  isAcceptedMove,
  isSolverPly,
  puzzlePositions,
  solverColor,
} from "./solution.ts";

// Black plays f7f6, then White mates on the back rank: Rb8# or Re8#.
const PUZZLE = {
  fen: "7k/5ppp/8/8/8/8/5PPP/1R2R1K1 b - - 0 1",
  moves: ["f7f6", "b1b8"],
};

describe("puzzlePositions", () => {
  it("lists the position before each move and after the last one", () => {
    const fens = puzzlePositions(PUZZLE);
    expect(fens).toHaveLength(3);
    expect(fens[0]).toBe(PUZZLE.fen);
    expect(fens[1]).toBe("7k/6pp/5p2/8/8/8/5PPP/1R2R1K1 w - - 0 2");
    expect(fens[2]).toBe("1R5k/6pp/5p2/8/8/8/5PPP/4R1K1 b - - 1 2");
  });

  it("throws on an illegal move", () => {
    expect(() =>
      puzzlePositions({ ...PUZZLE, moves: ["f7f5", "b1b9"] }),
    ).toThrow();
  });
});

describe("solverColor and isSolverPly", () => {
  it("gives the side that answers the first move", () => {
    expect(solverColor(PUZZLE)).toBe("white");
    expect(solverColor({ fen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1" })).toBe("black");
  });

  it("marks the odd moves of the line as the solver's", () => {
    expect([0, 1, 2, 3].map(isSolverPly)).toEqual([false, true, false, true]);
  });
});

describe("isAcceptedMove", () => {
  const fen = puzzlePositions(PUZZLE)[1] ?? "";

  it("accepts the move of the solution", () => {
    expect(isAcceptedMove(fen, "b1b8", "b1b8")).toBe(true);
  });

  it("accepts another checkmate (lichess rule)", () => {
    expect(isAcceptedMove(fen, "e1e8", "b1b8")).toBe(true);
  });

  it("refuses any other move", () => {
    expect(isAcceptedMove(fen, "b1b7", "b1b8")).toBe(false);
    expect(isAcceptedMove(fen, "e1e7", "b1b8")).toBe(false);
  });

  it("accepts both castling notations", () => {
    const castling = "4k3/8/8/8/8/8/8/4K2R w K - 0 1";
    expect(isAcceptedMove(castling, "e1h1", "e1g1")).toBe(true);
    expect(isAcceptedMove(castling, "e1g1", "e1h1")).toBe(true);
  });

  it("refuses an illegal move", () => {
    expect(isAcceptedMove(fen, "b1h7", "b1b8")).toBe(false);
  });
});

describe("fenAfterMove", () => {
  it("plays a legal move", () => {
    expect(fenAfterMove(PUZZLE.fen, "f7f6")).toBe(
      "7k/6pp/5p2/8/8/8/5PPP/1R2R1K1 w - - 0 2",
    );
  });
});
