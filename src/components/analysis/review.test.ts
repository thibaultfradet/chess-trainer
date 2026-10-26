import { INITIAL_FEN } from "chessops/fen";
import { describe, expect, it } from "vitest";
import type { ClassifiedMove } from "../../domain/classify.ts";
import { CLASSIFICATIONS, type Classification } from "../../domain/types.ts";
import { gamePositions } from "../../services/analysis/analyzeGame.ts";
import type { RetryState } from "../../stores/analysisStore.ts";
import {
  bestMoveText,
  boardView,
  gameMoves,
  isRetryable,
  lineMoves,
  LINE_MAX_PLIES,
  moveRows,
  movePhrase,
  reportOpening,
  showsBestArrow,
  type BoardViewInput,
} from "./review.ts";

/** 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 */
const RUY_LOPEZ = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"];
const POSITIONS = gamePositions(INITIAL_FEN, RUY_LOPEZ);
/** After 1. e4, Black to move. */
const AFTER_E4 = POSITIONS[1]!;

function classified(classifications: Classification[]): ClassifiedMove[] {
  return classifications.map((classification, index) => ({
    index,
    color: index % 2 === 0 ? "white" : "black",
    uci: RUY_LOPEZ[index]!,
    fenBefore: POSITIONS[index]!,
    fenAfter: POSITIONS[index + 1]!,
    classification,
    winBefore: 50,
    winAfter: 50,
    loss: 0,
    accuracy: 100,
  }));
}

describe("gameMoves", () => {
  it("writes the moves in French SAN with their numbers", () => {
    expect(gameMoves(INITIAL_FEN, RUY_LOPEZ)).toEqual([
      { ply: 1, color: "white", fullmoves: 1, san: "e4", uci: "e2e4" },
      { ply: 2, color: "black", fullmoves: 1, san: "e5", uci: "e7e5" },
      { ply: 3, color: "white", fullmoves: 2, san: "Cf3", uci: "g1f3" },
      { ply: 4, color: "black", fullmoves: 2, san: "Cc6", uci: "b8c6" },
      { ply: 5, color: "white", fullmoves: 3, san: "Fb5", uci: "f1b5" },
      { ply: 6, color: "black", fullmoves: 3, san: "a6", uci: "a7a6" },
    ]);
  });

  it("writes castling, checks and mates", () => {
    const moves = gameMoves("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", [
      "e1g1",
      "e8c8",
    ]);
    expect(moves.map((m) => m.san)).toEqual(["O-O", "O-O-O"]);
    const mate = gameMoves(INITIAL_FEN, ["f2f3", "e7e5", "g2g4", "d8h4"]);
    expect(mate.at(-1)?.san).toBe("Dh4#");
  });
});

describe("moveRows", () => {
  it("pairs the White and Black moves", () => {
    const rows = moveRows(gameMoves(INITIAL_FEN, RUY_LOPEZ.slice(0, 5)));
    expect(
      rows.map((r) => [r.fullmoves, r.white?.san, r.black?.san ?? null]),
    ).toEqual([
      [1, "e4", "e5"],
      [2, "Cf3", "Cc6"],
      [3, "Fb5", null],
    ]);
  });

  it("leaves the White cell empty when Black moves first", () => {
    const rows = moveRows(gameMoves(AFTER_E4, ["e7e5", "g1f3"]));
    expect(
      rows.map((r) => [r.fullmoves, r.white?.san ?? null, r.black?.san]),
    ).toEqual([
      [1, null, "e5"],
      [2, "Cf3", undefined],
    ]);
  });
});

describe("lineMoves", () => {
  it("numbers the White moves", () => {
    const line = lineMoves(INITIAL_FEN, ["e2e4", "e7e5", "g1f3"]);
    expect(line.map((m) => [m.number, m.san])).toEqual([
      ["1.", "e4"],
      [null, "e5"],
      ["2.", "Cf3"],
    ]);
    expect(line[2]?.fenAfter).toBe(POSITIONS[3]);
    expect(line.map((m) => m.index)).toEqual([0, 1, 2]);
  });

  it("numbers a first Black move with an ellipsis", () => {
    const line = lineMoves(AFTER_E4, ["e7e5", "g1f3"]);
    expect(line.map((m) => [m.number, m.san])).toEqual([
      ["1…", "e5"],
      ["2.", "Cf3"],
    ]);
  });

  it("keeps the first 10 half-moves", () => {
    expect(LINE_MAX_PLIES).toBe(10);
    const pv = ["g1f3", "g8f6", "f3g1", "f6g8"];
    const long = [...pv, ...pv, ...pv];
    expect(lineMoves(INITIAL_FEN, long)).toHaveLength(10);
    expect(lineMoves(INITIAL_FEN, long, 3)).toHaveLength(3);
  });

  it("stops at an illegal move", () => {
    const line = lineMoves(INITIAL_FEN, ["e2e4", "e2e4", "g1f3"]);
    expect(line.map((m) => m.san)).toEqual(["e4"]);
  });
});

describe("reportOpening", () => {
  it("names the position after the last Book move", () => {
    const moves = classified(["book", "book", "book", "book", "book", "best"]);
    expect(reportOpening(moves)).toBe("Ruy Lopez");
  });

  it("is null without any Book move", () => {
    expect(reportOpening(classified(["best", "good"]))).toBeNull();
  });
});

describe("movePhrase", () => {
  it("has one sentence per category", () => {
    const phrases = Object.fromEntries(
      CLASSIFICATIONS.map((c) => [c, movePhrase(c, "Cf3", "Ruy Lopez")]),
    );
    expect(phrases).toEqual({
      brilliant: "Cf3 est un coup brillant",
      excellent: "Cf3 est excellent",
      best: "Cf3 est le meilleur coup",
      veryGood: "Cf3 est un très bon coup",
      good: "Cf3 est un bon coup",
      book: "Cf3 est un coup de théorie (Ruy Lopez)",
      forced: "Cf3 est un coup forcé",
      inaccuracy: "Cf3 est une imprécision",
      mistake: "Cf3 est une erreur",
      blunder: "Cf3 est une gaffe",
      miss: "Cf3 est une occasion manquée",
    });
  });

  it("drops the parentheses without an opening name", () => {
    expect(movePhrase("book", "e4", null)).toBe("e4 est un coup de théorie");
  });
});

describe("isRetryable and bestMoveText", () => {
  const retryable = ["inaccuracy", "mistake", "blunder", "miss"];

  it("start from the Inaccuracy", () => {
    expect(CLASSIFICATIONS.filter(isRetryable).sort()).toEqual(
      [...retryable].sort(),
    );
  });

  it("give the best move from the Inaccuracy on", () => {
    for (const c of CLASSIFICATIONS) {
      expect(bestMoveText(c, "Fxf7+")).toBe(
        retryable.includes(c) ? "Le meilleur coup était Fxf7+." : null,
      );
    }
    expect(bestMoveText("blunder", undefined)).toBeNull();
  });
});

describe("showsBestArrow", () => {
  it("hides the arrow for the good moves that need none", () => {
    expect(CLASSIFICATIONS.filter((c) => !showsBestArrow(c)).sort()).toEqual(
      ["best", "book", "brilliant", "excellent", "forced"].sort(),
    );
  });
});

describe("boardView", () => {
  const base: BoardViewInput = {
    positions: POSITIONS,
    moves: RUY_LOPEZ,
    classified: null,
    ply: 0,
    preview: null,
    retry: null,
    bestUci: undefined,
    line: [],
  };
  const retry = (changes: Partial<RetryState>): RetryState => ({
    moveIndex: 2,
    status: "waiting",
    attempt: null,
    solution: false,
    ...changes,
  });

  it("shows the initial position without highlight", () => {
    expect(boardView(base)).toEqual({ fen: INITIAL_FEN, movable: null });
  });

  it("highlights the last move before the analysis", () => {
    expect(boardView({ ...base, ply: 3 })).toEqual({
      fen: POSITIONS[3],
      lastMove: ["g1", "f3"],
      movable: null,
    });
  });

  it("adds the badge and the best move arrow", () => {
    const moves = classified(["book", "book", "mistake", "best"]);
    expect(
      boardView({ ...base, classified: moves, ply: 3, bestUci: "f1c4" }),
    ).toEqual({
      fen: POSITIONS[3],
      lastMove: ["g1", "f3"],
      badge: { square: "f3", classification: "mistake" },
      arrow: ["f1", "c4"],
      movable: null,
    });
    const best = boardView({
      ...base,
      classified: moves,
      ply: 4,
      bestUci: "b8c6",
    });
    expect(best.badge).toEqual({ square: "c6", classification: "best" });
    expect(best.arrow).toBeUndefined();
  });

  it("shows a position of the variation", () => {
    const line = lineMoves(POSITIONS[2]!, ["f1c4", "g8f6"]);
    expect(
      boardView({
        ...base,
        classified: classified(["book", "book", "mistake"]),
        ply: 3,
        line,
        preview: { kind: "line", index: 1 },
      }),
    ).toEqual({
      fen: line[1]!.fenAfter,
      lastMove: ["g8", "f6"],
      movable: null,
    });
  });

  it("shows the best move before the current move", () => {
    expect(
      boardView({
        ...base,
        classified: classified(["book", "book", "mistake"]),
        ply: 3,
        bestUci: "f1c4",
        preview: { kind: "best" },
      }),
    ).toEqual({
      fen: POSITIONS[2],
      lastMove: ["e7", "e5"],
      arrow: ["f1", "c4"],
      movable: null,
    });
  });

  it("lets the mover play before the retried move", () => {
    const input = {
      ...base,
      classified: classified(["book", "book", "mistake"]),
      ply: 3,
      bestUci: "f1c4",
    };
    expect(boardView({ ...input, retry: retry({}) })).toEqual({
      fen: POSITIONS[2],
      lastMove: ["e7", "e5"],
      arrow: undefined,
      movable: "white",
    });
    expect(
      boardView({ ...input, retry: retry({ solution: true }) }).arrow,
    ).toEqual(["f1", "c4"]);
  });

  it("locks the board on an attempt", () => {
    const view = boardView({
      ...base,
      classified: classified(["book", "book", "mistake"]),
      ply: 3,
      retry: retry({ attempt: "f1c4", status: "evaluating", solution: true }),
    });
    expect(view).toEqual({
      fen: gamePositions(POSITIONS[2]!, ["f1c4"])[1],
      lastMove: ["f1", "c4"],
      movable: null,
    });
  });
});
