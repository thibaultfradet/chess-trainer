import { INITIAL_FEN } from "chessops/fen";
import { describe, expect, it } from "vitest";
import { gamePositions } from "../services/analysis/analyzeGame.ts";
import type {
  ClassifiedMove,
  GameClassification,
  PlayerSummary,
} from "./classify.ts";
import { buildMoveFacts } from "./facts.ts";
import {
  buildGameFacts,
  gameOpening,
  keyMomentFact,
  keyMomentMoves,
  type KeyMomentFact,
} from "./gameFacts.ts";
import { CLASSIFICATIONS, type Classification } from "./types.ts";

/** 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 */
const RUY_LOPEZ = [
  "e2e4",
  "e7e5",
  "g1f3",
  "b8c6",
  "f1b5",
  "a7a6",
  "b5a4",
  "g8f6",
];
const POSITIONS = gamePositions(INITIAL_FEN, RUY_LOPEZ);

/** Moves of the Ruy Lopez with these categories and win% losses. */
function classified(moves: [Classification, number][]): ClassifiedMove[] {
  return moves.map(([classification, loss], index) => ({
    index,
    color: index % 2 === 0 ? "white" : "black",
    uci: RUY_LOPEZ[index]!,
    fenBefore: POSITIONS[index]!,
    fenAfter: POSITIONS[index + 1]!,
    classification,
    winBefore: 50,
    winAfter: 50 - loss,
    loss,
    accuracy: 100,
  }));
}

function summary(
  accuracy: number | null,
  counts: Partial<Record<Classification, number>>,
): PlayerSummary {
  return {
    accuracy,
    counts: {
      ...(Object.fromEntries(CLASSIFICATIONS.map((c) => [c, 0])) as Record<
        Classification,
        number
      >),
      ...counts,
    },
  };
}

describe("keyMomentMoves", () => {
  const moves = classified([
    ["inaccuracy", 6],
    ["blunder", 40],
    ["mistake", 12],
    ["good", 4],
    ["blunder", 30],
    ["miss", 15],
    ["inaccuracy", 6],
    ["veryGood", 1],
  ]);

  it("keeps the 3 biggest errors of the user, in the order of the game", () => {
    expect(keyMomentMoves(moves, "white").map((m) => m.index)).toEqual([
      0, 2, 4,
    ]);
    expect(keyMomentMoves(moves, "black").map((m) => m.index)).toEqual([1, 5]);
  });

  it("takes both sides when the user's color is unknown", () => {
    expect(keyMomentMoves(moves, null).map((m) => m.index)).toEqual([1, 4, 5]);
  });

  it("prefers the earliest move on a tie", () => {
    const tied = classified([
      ["inaccuracy", 6],
      ["good", 3],
      ["inaccuracy", 6],
      ["good", 3],
      ["inaccuracy", 6],
      ["good", 3],
      ["inaccuracy", 6],
    ]);
    expect(keyMomentMoves(tied, "white").map((m) => m.index)).toEqual([
      0, 2, 4,
    ]);
  });

  it("ignores the moves that are not errors", () => {
    const clean = classified([
      ["book", 0],
      ["book", 0],
      ["good", 4],
      ["veryGood", 1],
    ]);
    expect(keyMomentMoves(clean, null)).toEqual([]);
  });
});

// White to move: Ra1 against the knight d4. Kd2?? allows ...Nb3+, which
// forks the king and the rook (see facts.test.ts).
const FORK_FEN = "4k3/8/8/8/3n4/8/8/R3K3 w - - 23 40";

describe("keyMomentFact", () => {
  it("keeps the facts of the move that matter in a summary", () => {
    const move: ClassifiedMove = {
      index: 78,
      color: "white",
      uci: "e1d2",
      fenBefore: FORK_FEN,
      fenAfter: "4k3/8/8/8/3n4/8/3K4/R7 b - - 24 40",
      classification: "blunder",
      winBefore: 84.6,
      winAfter: 20.2,
      loss: 64.4,
      accuracy: 10,
    };
    const facts = buildMoveFacts({
      ply: 79,
      move,
      evalBefore: {
        fen: FORK_FEN,
        depth: 18,
        lines: [
          {
            multipv: 1,
            depth: 18,
            score: { kind: "cp", value: 450 },
            pv: ["a1a4", "d4c6", "a4a6"],
          },
        ],
      },
      bestLineAfter: {
        multipv: 1,
        depth: 18,
        score: { kind: "cp", value: -254 },
        pv: ["d4b3", "d2c3", "b3a1"],
      },
      threat: null,
    });
    const moment = keyMomentFact(move, facts);
    expect(moment).toEqual({
      number: "40.",
      side: "blancs",
      played: { san: "Rd2", classification: "Gaffe" },
      best: "Ta4",
      winBefore: 85,
      winAfter: 20,
      winLoss: 64,
      allowed: facts.allowed,
      missed: facts.missed,
      hanging: facts.hanging,
    });
    expect(moment.allowed.map((motif) => motif.type)).toContain("fourchette");
  });

  it("numbers a Black move with an ellipsis", () => {
    const [, black] = classified([
      ["book", 0],
      ["blunder", 30],
    ]);
    const facts = buildMoveFacts({
      ply: 2,
      move: black!,
      evalBefore: {
        fen: POSITIONS[1]!,
        depth: 18,
        lines: [
          {
            multipv: 1,
            depth: 18,
            score: { kind: "cp", value: 30 },
            pv: ["c7c5"],
          },
        ],
      },
      bestLineAfter: null,
      threat: null,
    });
    expect(keyMomentFact(black!, facts).number).toBe("1…");
  });
});

describe("gameOpening", () => {
  it("names the position after the last Book move", () => {
    const moves = classified([
      ["book", 0],
      ["book", 0],
      ["book", 0],
      ["book", 0],
      ["book", 0],
      ["best", 0],
    ]);
    expect(gameOpening(moves)).toBe("Ruy Lopez");
  });

  it("is null without any Book move", () => {
    expect(gameOpening(classified([["best", 0]]))).toBeNull();
  });
});

describe("buildGameFacts", () => {
  const moment: KeyMomentFact = {
    number: "3…",
    side: "noirs",
    played: { san: "a6", classification: "Gaffe" },
    best: "Cf6",
    winBefore: 50,
    winAfter: 20,
    winLoss: 30,
    allowed: [],
    missed: [],
    hanging: [],
  };

  const analysis = (
    moves: ClassifiedMove[],
    white: PlayerSummary,
    black: PlayerSummary,
  ): GameClassification => ({
    algoVersion: 1,
    moves,
    players: { white, black },
  });

  it("gathers the accuracy, counters, opening, result and key moments", () => {
    const facts = buildGameFacts({
      analysis: analysis(
        classified([
          ["book", 0],
          ["book", 0],
          ["book", 0],
          ["book", 0],
          ["book", 0],
          ["blunder", 30],
        ]),
        summary(87.4321, { book: 3 }),
        summary(52.06, { book: 2, blunder: 1 }),
      ),
      userColor: "black",
      result: "1-0",
      keyMoments: [moment],
    });
    expect(facts).toEqual({
      userSide: "noirs",
      result: "victoire des blancs",
      opening: "Ruy Lopez",
      accuracy: { blancs: 87.4, noirs: 52.1 },
      counts: {
        blancs: { Théorie: 3 },
        noirs: { Théorie: 2, Gaffe: 1 },
      },
      keyMoments: [moment],
    });
    // Context first, key moments last.
    expect(Object.keys(facts)).toEqual([
      "userSide",
      "result",
      "opening",
      "accuracy",
      "counts",
      "keyMoments",
    ]);
  });

  it("leaves out what is unknown", () => {
    const facts = buildGameFacts({
      analysis: analysis(
        classified([["forced", 0]]),
        summary(null, { forced: 1 }),
        summary(null, {}),
      ),
      userColor: null,
      result: "*",
      keyMoments: [],
    });
    expect(facts).toEqual({
      accuracy: {},
      counts: { blancs: { Forcé: 1 }, noirs: {} },
      keyMoments: [],
    });
  });

  it("names a draw and a win of Black", () => {
    const facts = (result: "0-1" | "1/2-1/2") =>
      buildGameFacts({
        analysis: analysis([], summary(null, {}), summary(null, {})),
        userColor: "white",
        result,
        keyMoments: [],
      }).result;
    expect(facts("0-1")).toBe("victoire des noirs");
    expect(facts("1/2-1/2")).toBe("nulle");
  });
});
