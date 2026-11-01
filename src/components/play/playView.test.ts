import { describe, expect, it } from "vitest";
import {
  causeText,
  hintShapes,
  lastMoveSquares,
  resultTitle,
  tierOptionLabel,
  userOutcome,
} from "./playView.ts";

const FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const BEST = { fen: FEN, uci: "g1f3" };

describe("tierOptionLabel", () => {
  it("writes the tier and its approximate Elo", () => {
    expect(tierOptionLabel("club")).toBe("Club · ≈ 1600");
    expect(tierOptionLabel("beginner")).toBe("Débutant · ≈ 400");
    expect(tierOptionLabel("maximum")).toBe("Maximum · ≈ 3500");
  });
});

describe("hintShapes", () => {
  it("shows nothing before the first click", () => {
    expect(hintShapes(0, BEST, FEN)).toEqual([]);
  });

  it("highlights the start square, then draws the arrow alone", () => {
    expect(hintShapes(1, BEST, FEN)).toEqual([
      { kind: "highlight", square: "g1", brush: "hint" },
    ]);
    expect(hintShapes(2, BEST, FEN)).toEqual([
      { kind: "arrow", from: "g1", to: "f3", brush: "hint" },
    ]);
  });

  it("waits for the best move of the current position", () => {
    expect(hintShapes(1, null, FEN)).toEqual([]);
    expect(hintShapes(2, { ...BEST, fen: "other" }, FEN)).toEqual([]);
  });
});

describe("lastMoveSquares", () => {
  it("gives the squares of the last move", () => {
    expect(lastMoveSquares([])).toBeUndefined();
    expect(lastMoveSquares(["e2e4", "e7e5"])).toEqual(["e7", "e5"]);
    expect(lastMoveSquares(["e1g1"])).toEqual(["e1", "g1"]);
  });
});

describe("result", () => {
  it("is seen from the user's side", () => {
    const mate = { winner: "black", cause: "checkmate" } as const;
    expect(userOutcome(mate, "black")).toBe("win");
    expect(userOutcome(mate, "white")).toBe("loss");
    expect(resultTitle(mate, "black")).toBe("Victoire");
    expect(resultTitle(mate, "white")).toBe("Défaite");
    expect(resultTitle({ winner: null, cause: "stalemate" }, "white")).toBe(
      "Nulle",
    );
  });

  it("gives the cause", () => {
    expect(causeText({ winner: "white", cause: "checkmate" })).toBe("par mat");
    expect(causeText({ winner: null, cause: "timeout" })).toBe("au temps");
    expect(causeText({ winner: "white", cause: "resignation" })).toBe(
      "par abandon",
    );
    expect(causeText({ winner: null, cause: "stalemate" })).toBe("par pat");
    expect(causeText({ winner: null, cause: "repetition" })).toBe(
      "par répétition",
    );
    expect(causeText({ winner: null, cause: "fiftyMoves" })).toBe(
      "règle des 50 coups",
    );
    expect(causeText({ winner: null, cause: "insufficientMaterial" })).toBe(
      "matériel insuffisant",
    );
  });
});
