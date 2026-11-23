import { describe, expect, it } from "vitest";
import { PUZZLE_THEMES } from "../../domain/puzzles/themes.ts";
import {
  bestMoveShapes,
  bestMoveText,
  formatRate,
  frenchMove,
  isGameOver,
  moveHighlight,
  puzzleHintShapes,
  statusText,
  themeOptionGroups,
} from "./puzzleView.ts";

const FEN = "7k/6pp/5p2/8/8/8/5PPP/1R2R1K1 w - - 0 2";

describe("puzzleHintShapes", () => {
  it("shows the square of the piece, then the arrow", () => {
    expect(puzzleHintShapes(0, "b1b8")).toEqual([]);
    expect(puzzleHintShapes(1, "b1b8")).toEqual([
      { kind: "highlight", square: "b1", brush: "hint" },
    ]);
    expect(puzzleHintShapes(2, "b1b8")).toEqual([
      { kind: "arrow", from: "b1", to: "b8", brush: "hint" },
    ]);
    expect(puzzleHintShapes(2, null)).toEqual([]);
  });
});

describe("bestMoveShapes and bestMoveText", () => {
  const evaluation = {
    fen: FEN,
    score: { kind: "mate" as const, value: 1 },
    bestMove: "b1b8",
    depth: 20,
  };

  it("draws and names the best move of the current position", () => {
    expect(bestMoveShapes(evaluation, FEN)).toEqual([
      { kind: "arrow", from: "b1", to: "b8", brush: "best" },
    ]);
    expect(bestMoveText(evaluation, FEN)).toBe("Meilleur coup : Tb8# (M1)");
  });

  it("shows nothing for another position or without a move", () => {
    expect(bestMoveShapes(evaluation, "other")).toEqual([]);
    expect(bestMoveText({ ...evaluation, bestMove: null }, FEN)).toBeNull();
    expect(bestMoveText(null, FEN)).toBeNull();
  });
});

describe("statusText", () => {
  it("asks for the first move, then encourages", () => {
    expect(statusText("solving", 1, "white")).toBe(
      "Trouve le meilleur coup pour les Blancs.",
    );
    expect(statusText("solving", 1, "black")).toBe(
      "Trouve le meilleur coup pour les Noirs.",
    );
    expect(statusText("opponent", 2, "white")).toBe("Bon coup ! Continue.");
    expect(statusText("solving", 3, "white")).toBe("Bon coup ! Continue.");
  });

  it("explains a wrong move and the solution", () => {
    expect(statusText("wrong", 1, "white")).toBe(
      "Ce n'est pas le bon coup. Réessaie.",
    );
    expect(statusText("showing", 3, "white")).toBe("Voici la solution.");
    expect(statusText("done", 2, "white")).toBeNull();
  });
});

describe("moves", () => {
  it("writes the moves in French notation", () => {
    expect(frenchMove(FEN, "e1e7")).toBe("Te7");
    expect(moveHighlight("b1b8")).toEqual(["b1", "b8"]);
    expect(moveHighlight(undefined)).toBeUndefined();
  });
});

describe("themeOptionGroups", () => {
  it("offers every theme once, with its French label", () => {
    const groups = themeOptionGroups();
    const themes = groups.flatMap((group) => group.themes);
    expect(themes.map((theme) => theme.value).sort()).toEqual(
      [...PUZZLE_THEMES].sort(),
    );
    expect(groups[0]).toMatchObject({ group: "phase", label: "Phase" });
    expect(themes.find((theme) => theme.value === "fork")?.label).toBe(
      "Fourchette",
    );
  });
});

describe("formatRate", () => {
  it("rounds to the percent", () => {
    expect(formatRate(2 / 3)).toBe("67 %");
  });
});

describe("isGameOver", () => {
  it("detects a checkmate or a stalemate", () => {
    expect(isGameOver("1R5k/6pp/5p2/8/8/8/5PPP/4R1K1 b - - 1 2")).toBe(true);
    expect(isGameOver("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).toBe(true);
    expect(isGameOver(FEN)).toBe(false);
  });
});
