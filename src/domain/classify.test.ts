import { describe, expect, it } from "vitest";
import { INITIAL_FEN, makeFen } from "chessops/fen";
import { gameAccuracy, moveAccuracy } from "./accuracy.ts";
import {
  ALGO_VERSION,
  BRILLIANT_RULES,
  classifyByLoss,
  classifyGame,
  classifyMove,
  countLegalMoves,
  EXCELLENT_RULES,
  isSacrifice,
  isSacrificeKept,
  isSameValueRecapture,
  LOSS_THRESHOLDS,
  MISS_RULES,
} from "./classify.ts";
import type { MoveContext, PreviousMove } from "./classify.ts";
import { parseLegalUci, parsePosition, playUci } from "./position.ts";
import type {
  Classification,
  EngineLine,
  PositionEval,
  Score,
} from "./types.ts";
import { winPercentFromCp } from "./winPercent.ts";

// ---------------------------------------------------------------------------
// Fixtures: engine evaluations are made by hand.

const cp = (value: number): Score => ({ kind: "cp", value });
const mate = (value: number): Score => ({ kind: "mate", value });

/**
 * Centipawn score whose White win% is exactly `target`, so that the
 * thresholds can be tested at their exact value.
 */
function cpForWhiteWin(target: number): number {
  let lo = -1000;
  let hi = 1000;
  for (;;) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) {
      break;
    }
    if (winPercentFromCp(mid) < target) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  // Scan the neighbouring doubles for an exact match.
  const value = new Float64Array([lo]);
  const bits = new BigInt64Array(value.buffer);
  const base = bits[0]!;
  for (let delta = -200n; delta <= 200n; delta++) {
    bits[0] = base + delta;
    if (winPercentFromCp(value[0]!) === target) {
      return value[0]!;
    }
  }
  throw new Error(`No centipawn value gives exactly ${target}%`);
}

/** Score (White's point of view) giving `win`% to `color`. */
function scoreFor(win: number, color: "white" | "black"): Score {
  if (win === 100 || win === 0) {
    return mate((win === 100) === (color === "white") ? 3 : -3);
  }
  return cp(cpForWhiteWin(color === "white" ? win : 100 - win));
}

const line = (score: Score, pv: string[] = [], multipv = 1): EngineLine => ({
  multipv,
  depth: 18,
  score,
  pv,
});

interface Fixture {
  fen: string;
  uci: string;
  /** Mover's win% in P0 (best line). */
  winBefore: number;
  /** Mover's win% in P1. */
  winAfter: number;
  /** Mover's win% after the second best move of P0, if any. */
  secondWin?: number;
  /** First move of the best line of P0 (defaults to none). */
  bestMove?: string;
  /** Principal variation of P1. */
  pvAfter?: string[];
  legalMoveCount?: number;
  inBook?: boolean;
  bookPrefix?: boolean;
  previousMove?: PreviousMove | null;
}

function context(f: Fixture): MoveContext {
  const color = parsePosition(f.fen).turn;
  const lines = [
    line(scoreFor(f.winBefore, color), f.bestMove ? [f.bestMove] : []),
  ];
  if (f.secondWin !== undefined) {
    lines.push(line(scoreFor(f.secondWin, color), [], 2));
  }
  return {
    fenBefore: f.fen,
    uci: f.uci,
    evalBefore: { fen: f.fen, depth: 18, lines },
    bestLineAfter: line(scoreFor(f.winAfter, color), f.pvAfter ?? []),
    legalMoveCount: f.legalMoveCount ?? 20,
    inBook: f.inBook ?? false,
    bookPrefix: f.bookPrefix ?? false,
    previousMove: f.previousMove ?? null,
  };
}

const classify = (f: Fixture): Classification =>
  classifyMove(context(f)).classification;

function positions(fen: string, ucis: string[]) {
  const pos = parsePosition(fen);
  const before = pos.clone();
  const move = parseLegalUci(pos, ucis[0]!);
  pos.play(move);
  return { before, move, after: pos };
}

// Quiet position: the initial position, 1.Nf3.
const QUIET = { fen: INITIAL_FEN, uci: "g1f3" };

// Greek gift: 1.Bxh7+ Kxh7 2.Ng5+ Kg8 3.Qh5. White is up 3 before the move.
const GREEK = {
  fen: "rnbq1rk1/pppn1ppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/RNBQK2R w KQ - 0 1",
  uci: "d3h7",
  bestMove: "d3h7",
  // Material keeps 2 points below the balance before the move.
  pvAfter: ["g8h7", "f3g5", "h7g8", "d1h5"],
};
// Same sacrifice, but 2...Kg8 3.Nxe6 regains a pawn: only 1 point down.
const GREEK_REGAINED = ["g8h7", "f3g5", "h7g8", "g5e6"];

// 1.Qd7 leaves the knight c3 en prise: it was defended by the queen.
const HANGING = {
  fen: "6k1/5ppp/8/8/1b6/2N5/P2Q1PPP/6K1 w - - 0 1",
  uci: "d2d7",
  bestMove: "d2d7",
  pvAfter: ["b4c3", "g1f1", "c3e5", "f1e1"],
};

// Black has just played Nf6xd5, taking the white knight.
const KNIGHT_TAKES_KNIGHT: PreviousMove = {
  fenBefore: "4k3/8/4pn2/3N4/8/8/8/3QK3 b - - 0 1",
  uci: "f6d5",
  classification: "veryGood",
  winBefore: 50,
};
// White takes back with the queen; e6xd5 then wins the queen.
const QUEEN_RECAPTURE = {
  fen: "4k3/8/4p3/3n4/8/8/8/3QK3 w - - 0 2",
  uci: "d1d5",
  bestMove: "d1d5",
  pvAfter: ["e6d5", "e1e2", "e8e7", "e2e3"],
};

// ---------------------------------------------------------------------------

describe("constants", () => {
  it("are versioned with ALGO_VERSION = 1", () => {
    expect(ALGO_VERSION).toBe(1);
  });

  it("use the thresholds of docs/ANALYSIS.md", () => {
    expect(LOSS_THRESHOLDS).toEqual({
      best: 0.5,
      veryGood: 2,
      good: 5,
      inaccuracy: 10,
      mistake: 20,
    });
    expect(BRILLIANT_RULES).toEqual({
      maxLoss: 2,
      maxSee: -2,
      minMaterialDeficit: 2,
      pvPlies: 4,
      minWinAfter: 50,
      maxWinBefore: 95,
    });
    expect(EXCELLENT_RULES).toEqual({ minGap: 20, maxSecondWin: 90 });
    expect(MISS_RULES).toEqual({ minWinBefore: 60, tolerance: 5 });
  });
});

describe("§1 win% and loss", () => {
  it("computes winBefore from the best line and winAfter from P1", () => {
    const result = classifyMove(
      context({ ...QUIET, winBefore: 60, winAfter: 48 }),
    );
    expect(result.winBefore).toBe(60);
    expect(result.winAfter).toBe(48);
    expect(result.loss).toBe(12);
  });

  it("converts the scores to the point of view of Black", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    const ctx = context({ fen, uci: "g8f6", winBefore: 60, winAfter: 40 });
    // White's point of view in the engine data.
    expect(ctx.evalBefore.lines[0]!.score).toEqual(cp(cpForWhiteWin(40)));
    const result = classifyMove(ctx);
    expect(result.winBefore).toBe(60);
    expect(result.winAfter).toBe(40);
    expect(result.loss).toBe(20);
  });

  it("gives no negative loss when the move improves the evaluation", () => {
    const result = classifyMove(
      context({ ...QUIET, winBefore: 50, winAfter: 60 }),
    );
    expect(result.loss).toBe(0);
  });

  it("uses mate scores: 100 for the player, 0 against", () => {
    const result = classifyMove(
      context({ ...QUIET, winBefore: 100, winAfter: 0 }),
    );
    expect(result.winBefore).toBe(100);
    expect(result.winAfter).toBe(0);
    expect(result.classification).toBe("blunder");
  });

  it("gives 100 to the mover when P1 is checkmate, without engine line", () => {
    // Fool's mate: 2...Qh4#.
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";
    const ctx = context({ fen, uci: "d8h4", winBefore: 100, winAfter: 0 });
    const result = classifyMove({ ...ctx, bestLineAfter: null });
    expect(result.winAfter).toBe(100);
    expect(result.loss).toBe(0);
  });

  it("gives 100 to White when it checkmates", () => {
    // Back-rank mate: Ra8#.
    const fen = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1";
    const ctx = context({ fen, uci: "a1a8", winBefore: 100, winAfter: 0 });
    expect(classifyMove({ ...ctx, bestLineAfter: null }).winAfter).toBe(100);
  });

  it("gives 50 when P1 is stalemate", () => {
    const fen = "7k/8/6K1/8/8/8/8/5Q2 w - - 0 1";
    const ctx = context({ fen, uci: "f1f7", winBefore: 100, winAfter: 100 });
    const result = classifyMove({ ...ctx, bestLineAfter: null });
    expect(result.winAfter).toBe(50);
    expect(result.loss).toBe(50);
  });

  it("requires the best line of P0, and of P1 unless the game is over", () => {
    const ctx = context({ ...QUIET, winBefore: 50, winAfter: 50 });
    expect(() =>
      classifyMove({ ...ctx, evalBefore: { ...ctx.evalBefore, lines: [] } }),
    ).toThrow(/Missing engine line/);
    expect(() => classifyMove({ ...ctx, bestLineAfter: null })).toThrow(
      /Missing engine line/,
    );
  });

  it("rejects an illegal move", () => {
    expect(() =>
      classify({ ...QUIET, uci: "g1g3", winBefore: 50, winAfter: 50 }),
    ).toThrow(/Illegal move/);
  });
});

describe("§3 rules 6 to 10: Very good, Good, Inaccuracy, Mistake, Blunder", () => {
  it("Very good: loss ≤ 2", () => {
    expect(classifyByLoss(0.6)).toBe("veryGood");
    expect(classifyByLoss(2)).toBe("veryGood");
  });

  it("Good: 2 < loss ≤ 5", () => {
    expect(classifyByLoss(2.0001)).toBe("good");
    expect(classifyByLoss(5)).toBe("good");
  });

  it("Inaccuracy: 5 < loss ≤ 10", () => {
    expect(classifyByLoss(5.0001)).toBe("inaccuracy");
    expect(classifyByLoss(10)).toBe("inaccuracy");
  });

  it("Mistake: 10 < loss ≤ 20", () => {
    expect(classifyByLoss(10.0001)).toBe("mistake");
    expect(classifyByLoss(20)).toBe("mistake");
  });

  it("Blunder: loss > 20", () => {
    expect(classifyByLoss(20.0001)).toBe("blunder");
    expect(classifyByLoss(80)).toBe("blunder");
  });

  it("applies the thresholds at their exact value in classifyMove", () => {
    const at = (winBefore: number, winAfter: number) =>
      classify({ ...QUIET, winBefore, winAfter });
    expect(at(50, 48)).toBe("veryGood"); // loss 2
    expect(at(50, 47.5)).toBe("good"); // loss 2.5
    expect(at(70, 65)).toBe("good"); // loss 5
    expect(at(70, 64)).toBe("inaccuracy"); // loss 6
    expect(at(50, 40)).toBe("inaccuracy"); // loss 10
    expect(at(51, 40)).toBe("mistake"); // loss 11
    expect(at(50, 30)).toBe("mistake"); // loss 20
    expect(at(51, 30)).toBe("blunder"); // loss 21
  });
});

describe("§3 rule 0: Forced", () => {
  it("is a move with a single legal move, whatever its loss", () => {
    expect(
      classify({ ...QUIET, winBefore: 80, winAfter: 10, legalMoveCount: 1 }),
    ).toBe("forced");
  });

  it("does not apply with two legal moves", () => {
    expect(
      classify({ ...QUIET, winBefore: 80, winAfter: 10, legalMoveCount: 2 }),
    ).toBe("blunder");
  });

  it("is evaluated before Book", () => {
    expect(
      classify({
        ...QUIET,
        winBefore: 50,
        winAfter: 50,
        legalMoveCount: 1,
        inBook: true,
        bookPrefix: true,
      }),
    ).toBe("forced");
  });
});

describe("§3 rule 1: Book", () => {
  it("is a book position after a book prefix, whatever the loss", () => {
    expect(
      classify({
        ...QUIET,
        winBefore: 50,
        winAfter: 40,
        inBook: true,
        bookPrefix: true,
      }),
    ).toBe("book");
  });

  it("requires the position after the move to be in the book", () => {
    expect(
      classify({
        ...QUIET,
        winBefore: 50,
        winAfter: 40,
        inBook: false,
        bookPrefix: true,
      }),
    ).toBe("inaccuracy");
  });

  it("requires every previous move to be Book", () => {
    expect(
      classify({
        ...QUIET,
        winBefore: 50,
        winAfter: 40,
        inBook: true,
        bookPrefix: false,
      }),
    ).toBe("inaccuracy");
  });
});

describe("§4 Brilliant", () => {
  const brilliant = { ...GREEK, winBefore: 70, winAfter: 70 };

  it("is a sound, kept sacrifice with a loss ≤ 2", () => {
    expect(classify(brilliant)).toBe("brilliant");
  });

  it("also applies to a sacrifice that is not the engine's first choice", () => {
    expect(classify({ ...brilliant, bestMove: "a2a3" })).toBe("brilliant");
  });

  it("works for a piece left en prise (§4.2, second case)", () => {
    expect(classify({ ...HANGING, winBefore: 70, winAfter: 70 })).toBe(
      "brilliant",
    );
  });

  describe("§4.1 good move: loss ≤ 2", () => {
    it("accepts a loss of exactly 2", () => {
      expect(classify({ ...brilliant, winBefore: 52, winAfter: 50 })).toBe(
        "brilliant",
      );
    });

    it("rejects a loss above 2", () => {
      expect(classify({ ...brilliant, winBefore: 53, winAfter: 50 })).toBe(
        "best",
      );
    });
  });

  describe("§4.2 real sacrifice", () => {
    it("moved piece on a losing square: SEE ≤ −2", () => {
      const { before, move, after } = positions(GREEK.fen, [GREEK.uci]);
      expect(isSacrifice(before, move, after)).toBe(true);
    });

    it("accepts a SEE of exactly −2 (knight for a defended pawn)", () => {
      const { before, move, after } = positions(
        "4k3/8/4p3/3p4/8/4N3/8/4K3 w - - 0 1",
        ["e3d5"],
      );
      expect(isSacrifice(before, move, after)).toBe(true);
    });

    it("rejects a SEE of −1 (pawn sacrifice)", () => {
      const { before, move, after } = positions(
        "6k1/5ppp/8/8/1p6/8/P4PPP/6K1 w - - 0 1",
        ["a2a3"],
      );
      expect(isSacrifice(before, move, after)).toBe(false);
    });

    it("rejects a quiet move to a safe square", () => {
      const { before, move, after } = positions(GREEK.fen, ["a2a3"]);
      expect(isSacrifice(before, move, after)).toBe(false);
      expect(
        classify({ ...brilliant, uci: "a2a3", bestMove: "a2a3", pvAfter: [] }),
      ).toBe("best");
    });

    it("another piece newly left en prise (SEE ≤ −2 on its square)", () => {
      const { before, move, after } = positions(HANGING.fen, [HANGING.uci]);
      expect(isSacrifice(before, move, after)).toBe(true);
    });

    it("rejects a piece that was already en prise before the move", () => {
      // The knight c3 is not defended before 1.Qd7 either.
      const { before, move, after } = positions(
        "6k1/5ppp/8/8/1b6/2N5/P4PPP/3Q2K1 w - - 0 1",
        ["d1d7"],
      );
      expect(isSacrifice(before, move, after)).toBe(false);
    });
  });

  describe("§4.3 sacrifice kept over 4 half-moves of the PV", () => {
    const line4 = (pv: string[]) => line(cp(0), pv);

    it("accepts a balance exactly 2 points below", () => {
      const { before, after } = positions(GREEK.fen, [GREEK.uci]);
      expect(isSacrificeKept(before, after, line4(GREEK.pvAfter))).toBe(true);
    });

    it("rejects material regained within 4 half-moves (1 point below)", () => {
      const { before, after } = positions(GREEK.fen, [GREEK.uci]);
      expect(isSacrificeKept(before, after, line4(GREEK_REGAINED))).toBe(false);
      expect(classify({ ...brilliant, pvAfter: GREEK_REGAINED })).toBe("best");
    });

    it("only looks at the first 4 half-moves", () => {
      const { before, after } = positions(GREEK.fen, [GREEK.uci]);
      // 4...Nf6 5.Qxf7?? would come after the window.
      const longer = [...GREEK.pvAfter, "d7f6", "h5f7"];
      expect(isSacrificeKept(before, after, line4(longer))).toBe(true);
    });

    it("uses the end of a shorter PV", () => {
      const { before, after } = positions(GREEK.fen, [GREEK.uci]);
      expect(isSacrificeKept(before, after, line4(["g8h7"]))).toBe(true);
    });

    it("rejects a sacrifice that the PV does not accept", () => {
      const { before, after } = positions(GREEK.fen, [GREEK.uci]);
      expect(isSacrificeKept(before, after, line4([]))).toBe(false);
      expect(isSacrificeKept(before, after, null)).toBe(false);
    });
  });

  describe("§4.4 sound position: winAfter ≥ 50", () => {
    it("accepts winAfter = 50", () => {
      expect(classify({ ...brilliant, winBefore: 50, winAfter: 50 })).toBe(
        "brilliant",
      );
    });

    it("rejects winAfter < 50", () => {
      expect(classify({ ...brilliant, winBefore: 50, winAfter: 49.5 })).toBe(
        "best",
      );
    });
  });

  describe("§4.5 not already crushing: winBefore < 95", () => {
    it("accepts winBefore = 94", () => {
      expect(classify({ ...brilliant, winBefore: 94, winAfter: 94 })).toBe(
        "brilliant",
      );
    });

    it("rejects winBefore = 95", () => {
      expect(classify({ ...brilliant, winBefore: 95, winAfter: 95 })).toBe(
        "best",
      );
    });
  });

  describe("§4.6 not the only legal move, not a same-value recapture", () => {
    it("a single legal move is Forced", () => {
      expect(classify({ ...brilliant, legalMoveCount: 1 })).toBe("forced");
    });

    it("rejects a sacrifice that takes back a piece of the same value", () => {
      const recapture = {
        ...QUEEN_RECAPTURE,
        winBefore: 70,
        winAfter: 70,
        previousMove: KNIGHT_TAKES_KNIGHT,
      };
      expect(classify(recapture)).toBe("best");
    });

    it("accepts the same sacrifice when it is not a recapture", () => {
      const sacrifice = {
        ...QUEEN_RECAPTURE,
        winBefore: 70,
        winAfter: 70,
        previousMove: null,
      };
      expect(classify(sacrifice)).toBe("brilliant");
    });
  });
});

describe("§5 Excellent (only good move)", () => {
  const excellent = {
    ...QUIET,
    bestMove: "g1f3",
    winBefore: 70,
    winAfter: 70,
    secondWin: 50,
  };

  it("is the only good move when the second best is 20 points worse", () => {
    expect(classify(excellent)).toBe("excellent");
  });

  describe("§5.1 played move = PV1, or loss ≤ 0.5", () => {
    it("accepts another move with a loss of exactly 0.5", () => {
      expect(
        classify({
          ...excellent,
          uci: "e2e4",
          winBefore: 50.5,
          winAfter: 50,
          secondWin: 30,
        }),
      ).toBe("excellent");
    });

    it("rejects another move with a loss above 0.5", () => {
      expect(
        classify({
          ...excellent,
          uci: "e2e4",
          winBefore: 51,
          winAfter: 50,
          secondWin: 30,
        }),
      ).toBe("veryGood");
    });
  });

  describe("§5.2 gap with the second best move ≥ 20", () => {
    it("accepts a gap of exactly 20", () => {
      expect(classify({ ...excellent, winBefore: 70, secondWin: 50 })).toBe(
        "excellent",
      );
    });

    it("rejects a gap below 20", () => {
      expect(classify({ ...excellent, winBefore: 70, secondWin: 50.5 })).toBe(
        "best",
      );
    });

    it("requires a second line", () => {
      expect(classify({ ...excellent, secondWin: undefined })).toBe("best");
    });
  });

  describe("§5.3 real stake: win%(PV2) < 90", () => {
    // Safeguard (decision A10): with win% ≤ 100, a gap of 20 already
    // implies win%(PV2) ≤ 80.
    it("accepts win%(PV2) = 80 with a mate as best move", () => {
      expect(
        classify({
          ...excellent,
          winBefore: 100,
          winAfter: 100,
          secondWin: 80,
        }),
      ).toBe("excellent");
    });

    it("rejects win%(PV2) = 90", () => {
      expect(
        classify({
          ...excellent,
          winBefore: 100,
          winAfter: 100,
          secondWin: 90,
        }),
      ).toBe("best");
    });
  });

  describe("§5.4 more than one legal move, not a same-value recapture", () => {
    // Black has just played Nf6xd5; e4xd5 takes back a knight for a knight.
    const recapture = {
      fen: "4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 2",
      uci: "e4d5",
      bestMove: "e4d5",
      winBefore: 70,
      winAfter: 70,
      secondWin: 30,
    };
    const previousMove: PreviousMove = {
      fenBefore: "4k3/8/5n2/3N4/4P3/8/8/4K3 b - - 0 1",
      uci: "f6d5",
      classification: "best",
      winBefore: 50,
    };

    it("a single legal move is Forced", () => {
      expect(classify({ ...excellent, legalMoveCount: 1 })).toBe("forced");
    });

    it("rejects a same-value recapture", () => {
      expect(classify({ ...recapture, previousMove })).toBe("best");
    });

    it("accepts the same capture when it is not a recapture", () => {
      expect(classify({ ...recapture, previousMove: null })).toBe("excellent");
    });
  });
});

describe("§3 rule 4: Best move", () => {
  it("is the engine's first move, even with a loss above 0.5", () => {
    expect(
      classify({ ...QUIET, bestMove: "g1f3", winBefore: 60, winAfter: 48 }),
    ).toBe("best");
  });

  it("is any move with a loss of exactly 0.5", () => {
    expect(
      classify({ ...QUIET, bestMove: "e2e4", winBefore: 50, winAfter: 49.5 }),
    ).toBe("best");
  });

  it("rejects another move with a loss above 0.5", () => {
    expect(
      classify({ ...QUIET, bestMove: "e2e4", winBefore: 50.5, winAfter: 49.5 }),
    ).toBe("veryGood");
  });

  it("accepts both castling notations", () => {
    const fen = "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1";
    const castle = { fen, winBefore: 60, winAfter: 59 };
    expect(classify({ ...castle, uci: "e1g1", bestMove: "e1g1" })).toBe("best");
    expect(classify({ ...castle, uci: "e1h1", bestMove: "e1g1" })).toBe("best");
    expect(classify({ ...castle, uci: "e1g1", bestMove: "e1c1" })).toBe(
      "veryGood",
    );
  });

  it("compares the promotion piece", () => {
    const fen = "8/P6k/8/8/8/8/8/K7 w - - 0 1";
    const promotion = { fen, winBefore: 100, winAfter: 60, bestMove: "a7a8q" };
    expect(classify({ ...promotion, uci: "a7a8q" })).toBe("best");
    expect(classify({ ...promotion, uci: "a7a8n" })).toBe("blunder");
  });
});

describe("§6 Miss", () => {
  // The opponent was at 30% (the player at 70%) before its mistake; the
  // player is at 80% and drops to 65%: loss 15, back to 70 − 5.
  const opponentMistake: PreviousMove = {
    fenBefore: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    uci: "e2e4",
    classification: "mistake",
    winBefore: 30,
  };
  const BLACK_FEN =
    "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  const miss = {
    fen: BLACK_FEN,
    uci: "g8f6",
    bestMove: "d7d5",
    winBefore: 80,
    winAfter: 65,
    previousMove: opponentMistake,
  };

  it("replaces a Mistake", () => {
    expect(classify(miss)).toBe("miss");
  });

  it("replaces a Blunder", () => {
    expect(classify({ ...miss, winBefore: 95 })).toBe("miss");
  });

  it("does not replace an Inaccuracy", () => {
    expect(classify({ ...miss, winBefore: 70, winAfter: 65 })).toBe("good");
    expect(classify({ ...miss, winBefore: 75, winAfter: 65 })).toBe(
      "inaccuracy",
    );
  });

  describe("§6.1 the opponent's previous move is a Mistake or a Blunder", () => {
    it("accepts a previous Blunder", () => {
      expect(
        classify({
          ...miss,
          previousMove: { ...opponentMistake, classification: "blunder" },
        }),
      ).toBe("miss");
    });

    it("rejects a previous Inaccuracy", () => {
      expect(
        classify({
          ...miss,
          previousMove: { ...opponentMistake, classification: "inaccuracy" },
        }),
      ).toBe("mistake");
    });

    it("rejects a previous Miss (decision A11)", () => {
      expect(
        classify({
          ...miss,
          previousMove: { ...opponentMistake, classification: "miss" },
        }),
      ).toBe("mistake");
    });

    it("rejects the first move of the game", () => {
      expect(classify({ ...miss, previousMove: null })).toBe("mistake");
    });
  });

  describe("§6.2 winBefore ≥ 60", () => {
    // Opponent at 55% before its mistake: the player was at 45%.
    const previousMove = { ...opponentMistake, winBefore: 55 };

    it("accepts winBefore = 60", () => {
      expect(
        classify({ ...miss, previousMove, winBefore: 60, winAfter: 40 }),
      ).toBe("miss");
    });

    it("rejects winBefore < 60", () => {
      expect(
        classify({ ...miss, previousMove, winBefore: 59, winAfter: 40 }),
      ).toBe("mistake");
    });
  });

  describe("§6.3 winAfter ≥ win% before the opponent's error − 5", () => {
    it("accepts winAfter exactly 5 points below", () => {
      expect(classify({ ...miss, winAfter: 65 })).toBe("miss");
    });

    it("rejects winAfter more than 5 points below", () => {
      expect(classify({ ...miss, winAfter: 64 })).toBe("mistake");
      expect(classify({ ...miss, winBefore: 95, winAfter: 64 })).toBe(
        "blunder",
      );
    });
  });
});

describe("§3 evaluation order", () => {
  it("Brilliant before Excellent", () => {
    expect(
      classify({ ...GREEK, winBefore: 70, winAfter: 70, secondWin: 40 }),
    ).toBe("brilliant");
  });

  it("Excellent before Best", () => {
    expect(
      classify({
        ...QUIET,
        bestMove: "g1f3",
        winBefore: 70,
        winAfter: 70,
        secondWin: 40,
      }),
    ).toBe("excellent");
  });

  it("Best before Miss", () => {
    const previousMove: PreviousMove = {
      fenBefore: INITIAL_FEN,
      uci: "e2e4",
      classification: "blunder",
      winBefore: 30,
    };
    const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    expect(
      classify({
        fen,
        uci: "g8f6",
        bestMove: "g8f6",
        winBefore: 80,
        winAfter: 65,
        previousMove,
      }),
    ).toBe("best");
  });

  it("Book before Brilliant", () => {
    expect(
      classify({
        ...GREEK,
        winBefore: 70,
        winAfter: 70,
        inBook: true,
        bookPrefix: true,
      }),
    ).toBe("book");
  });
});

describe("isSameValueRecapture", () => {
  const check = (
    prevFen: string,
    prevUci: string,
    fen: string,
    uci: string,
  ) => {
    const pos = parsePosition(fen);
    const previous: PreviousMove = {
      fenBefore: prevFen,
      uci: prevUci,
      classification: "best",
      winBefore: 50,
    };
    return isSameValueRecapture(pos, parseLegalUci(pos, uci), previous);
  };

  it("detects a knight taken back for a knight", () => {
    expect(
      check(KNIGHT_TAKES_KNIGHT.fenBefore, "f6d5", QUEEN_RECAPTURE.fen, "d1d5"),
    ).toBe(true);
  });

  it("detects a bishop taken back for a knight (same value)", () => {
    expect(
      check(
        "4k3/8/8/3N4/8/1b6/8/3QK3 b - - 0 1",
        "b3d5",
        "4k3/8/8/3b4/8/8/8/3QK3 w - - 0 2",
        "d1d5",
      ),
    ).toBe(true);
  });

  it("detects a pawn taken back after an en passant capture", () => {
    expect(
      check(
        "4k3/8/8/8/3Pp3/8/2P5/4K3 b - d3 0 1",
        "e4d3",
        "4k3/8/8/8/8/3p4/2P5/4K3 w - - 0 2",
        "c2d3",
      ),
    ).toBe(true);
  });

  it("rejects a capture of a piece of another value", () => {
    // Black took the knight with the rook; Qxd5 wins the exchange.
    expect(
      check(
        "3rk3/8/8/3N4/8/8/8/3QK3 b - - 0 1",
        "d8d5",
        "4k3/8/8/3r4/8/8/8/3QK3 w - - 0 2",
        "d1d5",
      ),
    ).toBe(false);
  });

  it("rejects a capture on another square", () => {
    expect(
      check(
        "4k3/8/5n2/3N4/8/8/n7/Q3K3 b - - 0 1",
        "f6d5",
        "4k3/8/8/3n4/8/8/n7/Q3K3 w - - 0 2",
        "a1a2",
      ),
    ).toBe(false);
  });

  it("rejects a capture after a quiet move", () => {
    expect(
      check(
        "4k3/8/5n2/8/8/8/8/3QK3 b - - 0 1",
        "f6d5",
        "4k3/8/8/3n4/8/8/8/3QK3 w - - 0 2",
        "d1d5",
      ),
    ).toBe(false);
  });

  it("rejects the first move of the game", () => {
    const pos = parsePosition(INITIAL_FEN);
    expect(isSameValueRecapture(pos, parseLegalUci(pos, "e2e4"), null)).toBe(
      false,
    );
  });
});

describe("countLegalMoves", () => {
  it("counts 20 moves in the initial position", () => {
    expect(countLegalMoves(parsePosition(INITIAL_FEN))).toBe(20);
  });

  it("counts a single move when in check with one escape", () => {
    expect(
      countLegalMoves(parsePosition("k7/8/8/8/8/8/5PP1/r5K1 w - - 0 1")),
    ).toBe(1);
  });

  it("counts each promotion piece and each castling once", () => {
    // a7-a8 (4 promotions) + 5 king moves.
    expect(
      countLegalMoves(parsePosition("7k/P7/8/8/8/8/8/4K3 w - - 0 1")),
    ).toBe(9);
    // 2 castlings + 5 king moves + rook moves (a1: 3 + 7, h1: 2 + 7).
    expect(
      countLegalMoves(parsePosition("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1")),
    ).toBe(26);
  });
});

// ---------------------------------------------------------------------------

/** Evaluations of every position of a game, from White's win% series. */
function gameEvals(
  initialFen: string,
  moves: string[],
  whiteWins: number[],
  bestMoves: (string | undefined)[] = [],
): PositionEval[] {
  const pos = parsePosition(initialFen);
  const evals: PositionEval[] = [];
  whiteWins.forEach((win, index) => {
    const fen = makeFen(pos.toSetup());
    const best = bestMoves[index];
    evals.push({
      fen,
      depth: 18,
      lines: pos.isEnd()
        ? []
        : [line(scoreFor(win, "white"), best ? [best] : [])],
    });
    if (index < moves.length) {
      playUci(pos, moves[index]!);
    }
  });
  return evals;
}

describe("classifyGame", () => {
  const notBook = () => false;

  it("classifies a real opening as Book until it leaves the book", () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bb5 Ke7?
    const moves = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "e8e7"];
    const evals = gameEvals(
      INITIAL_FEN,
      moves,
      [52, 52, 52, 52, 53, 53, 75],
      [...moves.slice(0, 5), "g8f6"],
    );
    const result = classifyGame({ initialFen: INITIAL_FEN, moves, evals });
    expect(result.moves.map((m) => m.classification)).toEqual([
      "book",
      "book",
      "book",
      "book",
      "book",
      "blunder",
    ]);
    expect(result.moves[5]!.loss).toBe(22);
    expect(result.players.white.counts.book).toBe(3);
    expect(result.players.black.counts.book).toBe(2);
    expect(result.players.black.counts.blunder).toBe(1);
  });

  it("returns winBefore, winAfter, loss and accuracy of every move", () => {
    const moves = ["e2e4", "e7e5", "g1f3"];
    const evals = gameEvals(INITIAL_FEN, moves, [50, 60, 70, 65]);
    const result = classifyGame(
      { initialFen: INITIAL_FEN, moves, evals },
      notBook,
    );
    expect(result.algoVersion).toBe(ALGO_VERSION);
    const [first, second, third] = result.moves;
    expect(first).toMatchObject({
      index: 0,
      color: "white",
      uci: "e2e4",
      winBefore: 50,
      winAfter: 60,
      loss: 0,
    });
    expect(second).toMatchObject({
      index: 1,
      color: "black",
      winBefore: 40,
      winAfter: 30,
      loss: 10,
    });
    expect(third).toMatchObject({
      index: 2,
      color: "white",
      winBefore: 70,
      winAfter: 65,
      loss: 5,
    });
    expect(second!.accuracy).toBe(moveAccuracy(40, 30));
    expect(second!.fenBefore).toBe(evals[1]!.fen);
    expect(second!.fenAfter).toBe(evals[2]!.fen);
  });

  it("computes the game accuracy of each player (Lichess algorithm)", () => {
    const moves = ["e2e4", "e7e5", "g1f3", "b8c6"];
    const wins = [50, 40, 70, 30, 35];
    const result = classifyGame(
      {
        initialFen: INITIAL_FEN,
        moves,
        evals: gameEvals(INITIAL_FEN, moves, wins),
      },
      notBook,
    );
    const expected = gameAccuracy({
      whiteWinPercents: wins,
      startColor: "white",
    });
    expect(result.players.white.accuracy).toBe(expected.white);
    expect(result.players.black.accuracy).toBe(expected.black);
  });

  it("excludes Forced moves from the accuracy and counts them apart", () => {
    // 1.Kh2 is the only legal move.
    const fen = "k7/8/8/8/8/8/5PP1/r5K1 w - - 0 1";
    const moves = ["g1h2", "a8b8", "g2g3"];
    const wins = [10, 10, 10, 10];
    const result = classifyGame(
      { initialFen: fen, moves, evals: gameEvals(fen, moves, wins, moves) },
      notBook,
    );
    expect(result.moves[0]!.classification).toBe("forced");
    expect(result.moves[0]!.accuracy).toBeNull();
    expect(result.players.white.counts.forced).toBe(1);
    expect(result.players.white.counts.best).toBe(1);
    const expected = gameAccuracy({
      whiteWinPercents: wins,
      startColor: "white",
      excludedMoves: new Set([0]),
    });
    expect(result.players.white.accuracy).toBe(expected.white);
  });

  it("gives null accuracy to a player whose only move is Forced", () => {
    const fen = "k7/8/8/8/8/8/5PP1/r5K1 w - - 0 1";
    const moves = ["g1h2"];
    const result = classifyGame(
      { initialFen: fen, moves, evals: gameEvals(fen, moves, [10, 10]) },
      notBook,
    );
    expect(result.players.white.accuracy).toBeNull();
    expect(result.players.black.accuracy).toBeNull();
  });

  it("stops Book at the first move out of the book", () => {
    const moves = ["e2e4", "e7e5", "g1f3", "b8c6"];
    const outOfBook = new Set([2]);
    let call = 0;
    const isBook = () => !outOfBook.has(call++);
    const result = classifyGame(
      {
        initialFen: INITIAL_FEN,
        moves,
        evals: gameEvals(INITIAL_FEN, moves, [50, 50, 50, 50, 50], moves),
      },
      isBook,
    );
    expect(result.moves.map((m) => m.classification)).toEqual([
      "book",
      "book",
      "best",
      "best",
    ]);
  });

  it("passes the opponent's previous move to the Miss rule", () => {
    // White blunders (50 → 20), Black misses the win (80 → 65 for Black).
    const moves = ["e2e4", "e7e5"];
    const result = classifyGame(
      {
        initialFen: INITIAL_FEN,
        moves,
        evals: gameEvals(INITIAL_FEN, moves, [50, 20, 35], ["d2d4", "d7d5"]),
      },
      notBook,
    );
    expect(result.moves.map((m) => m.classification)).toEqual([
      "blunder",
      "miss",
    ]);
    expect(result.players.black.counts.miss).toBe(1);
  });

  it("resolves a final checkmate from the rules", () => {
    // Fool's mate: 1.f3 e5 2.g4 Qh4#.
    const moves = ["f2f3", "e7e5", "g2g4", "d8h4"];
    const evals = gameEvals(INITIAL_FEN, moves, [50, 40, 40, 0, 0], moves);
    const result = classifyGame(
      { initialFen: INITIAL_FEN, moves, evals },
      notBook,
    );
    expect(evals[4]!.lines).toEqual([]);
    expect(result.moves[3]).toMatchObject({
      winBefore: 100,
      winAfter: 100,
      classification: "best",
    });
  });

  it("counts every move once per player", () => {
    const moves = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"];
    const result = classifyGame(
      {
        initialFen: INITIAL_FEN,
        moves,
        evals: gameEvals(INITIAL_FEN, moves, [50, 50, 50, 50, 50, 50]),
      },
      notBook,
    );
    const total = (counts: Record<Classification, number>) =>
      Object.values(counts).reduce((sum, n) => sum + n, 0);
    expect(total(result.players.white.counts)).toBe(3);
    expect(total(result.players.black.counts)).toBe(2);
  });

  it("rejects evaluations that do not match the game", () => {
    const moves = ["e2e4"];
    const evals = gameEvals(INITIAL_FEN, moves, [50, 50]);
    expect(() =>
      classifyGame({
        initialFen: INITIAL_FEN,
        moves,
        evals: evals.slice(0, 1),
      }),
    ).toThrow(/Expected 2 evaluations/);
    expect(() =>
      classifyGame({
        initialFen: INITIAL_FEN,
        moves,
        evals: [evals[1]!, evals[0]!],
      }),
    ).toThrow(/does not match/);
  });
});
