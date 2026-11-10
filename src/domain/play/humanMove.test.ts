import { describe, expect, it, vi } from "vitest";
import type { PositionEval } from "../types.ts";
import {
  bestWinPercent,
  candidatesFromEval,
  candidatesOfQuality,
  checkProbabilities,
  drawQuality,
  MOVE_QUALITIES,
  pickHumanMove,
  qualityOfLoss,
  seededRandom,
  type Candidate,
  type MoveQuality,
  type QualityProbabilities,
} from "./humanMove.ts";

const PROBABILITIES: QualityProbabilities = {
  best: 0.5,
  good: 0.2,
  inaccuracy: 0.15,
  mistake: 0.1,
  blunder: 0.05,
};

/** Two candidates in each band. */
const EVERY_BAND: Candidate[] = [
  { uci: "e2e4", loss: 0 },
  { uci: "d2d4", loss: 1.5 },
  { uci: "g1f3", loss: 3 },
  { uci: "c2c4", loss: 4.5 },
  { uci: "b1c3", loss: 7 },
  { uci: "f2f4", loss: 9 },
  { uci: "g2g4", loss: 12 },
  { uci: "b2b4", loss: 18 },
  { uci: "h2h4", loss: 25 },
  { uci: "a2a4", loss: 60 },
];

describe("qualityOfLoss", () => {
  it("uses the bands of the classification", () => {
    expect(qualityOfLoss(0)).toBe("best");
    expect(qualityOfLoss(2)).toBe("best");
    expect(qualityOfLoss(2.01)).toBe("good");
    expect(qualityOfLoss(5)).toBe("good");
    expect(qualityOfLoss(5.01)).toBe("inaccuracy");
    expect(qualityOfLoss(10)).toBe("inaccuracy");
    expect(qualityOfLoss(10.01)).toBe("mistake");
    expect(qualityOfLoss(20)).toBe("mistake");
    expect(qualityOfLoss(20.01)).toBe("blunder");
    expect(qualityOfLoss(100)).toBe("blunder");
  });
});

describe("checkProbabilities", () => {
  it("accepts probabilities summing to 1", () => {
    expect(() => checkProbabilities(PROBABILITIES)).not.toThrow();
  });

  it("rejects a sum other than 1 or a negative probability", () => {
    expect(() => checkProbabilities({ ...PROBABILITIES, best: 0.6 })).toThrow(
      RangeError,
    );
    expect(() =>
      checkProbabilities({ ...PROBABILITIES, best: 0.6, blunder: -0.05 }),
    ).toThrow(RangeError);
    expect(() =>
      checkProbabilities({ ...PROBABILITIES, best: Number.NaN }),
    ).toThrow(RangeError);
  });
});

describe("drawQuality", () => {
  it("follows the probabilities over 10 000 seeded draws", () => {
    const random = seededRandom(42);
    const counts = Object.fromEntries(
      MOVE_QUALITIES.map((q) => [q, 0]),
    ) as Record<MoveQuality, number>;
    for (let i = 0; i < 10_000; i++) {
      counts[drawQuality(PROBABILITIES, random)] += 1;
    }
    for (const quality of MOVE_QUALITIES) {
      expect(
        Math.abs(counts[quality] / 10_000 - PROBABILITIES[quality]),
      ).toBeLessThanOrEqual(0.02);
    }
  });

  it("never draws a category of probability 0", () => {
    const probabilities = { ...PROBABILITIES, best: 0.55, blunder: 0 };
    expect(drawQuality(probabilities, () => 0.999999)).toBe("mistake");
    expect(drawQuality({ ...probabilities, good: 0.2 }, () => 0)).toBe("best");
  });
});

describe("candidatesOfQuality", () => {
  it("returns the candidates of the band", () => {
    expect(
      candidatesOfQuality(EVERY_BAND, "mistake").map((c) => c.uci),
    ).toEqual(["g2g4", "b2b4"]);
  });

  it("falls back on the largest loss below an empty band", () => {
    const candidates = [
      { uci: "e2e4", loss: 0 },
      { uci: "d2d4", loss: 3 },
      { uci: "g1f3", loss: 12 },
    ];
    expect(candidatesOfQuality(candidates, "blunder")).toEqual([
      { uci: "g1f3", loss: 12 },
    ]);
    // Less severe first, even when a more severe loss is closer.
    expect(
      candidatesOfQuality(
        [
          { uci: "e2e4", loss: 0 },
          { uci: "d2d4", loss: 0.5 },
          { uci: "g1f3", loss: 5.5 },
        ],
        "good",
      ),
    ).toEqual([{ uci: "d2d4", loss: 0.5 }]);
  });

  it("falls back on the smallest loss above when nothing is less severe", () => {
    const candidates = [
      { uci: "e2e4", loss: 30 },
      { uci: "d2d4", loss: 8 },
      { uci: "g1f3", loss: 8 },
    ];
    expect(candidatesOfQuality(candidates, "good")).toEqual([
      { uci: "d2d4", loss: 8 },
      { uci: "g1f3", loss: 8 },
    ]);
  });
});

describe("pickHumanMove", () => {
  it("plays the single legal move without any draw", () => {
    const random = vi.fn(() => 0.5);
    const only = { uci: "e1f1", loss: 0 };
    expect(pickHumanMove([only], PROBABILITIES, random)).toBe(only);
    expect(random).not.toHaveBeenCalled();
  });

  it("plays the shortest mate when the best category is drawn", () => {
    const candidates: Candidate[] = [
      { uci: "e2e4", loss: 0, mateIn: 3 },
      { uci: "d1h5", loss: 0, mateIn: 1 },
      { uci: "g1f3", loss: 1 },
      { uci: "a2a4", loss: 40 },
    ];
    const random = seededRandom(3);
    const best = { best: 1, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
    for (let i = 0; i < 100; i++) {
      expect(pickHumanMove(candidates, best, random).uci).toBe("d1h5");
    }
    const blunder = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 1 };
    expect(pickHumanMove(candidates, blunder, random).uci).toBe("a2a4");
  });

  it("plays the best move of a decided position when the best category is drawn", () => {
    const candidates: Candidate[] = [
      { uci: "g1f3", loss: 1 },
      { uci: "e2e4", loss: 0 },
      { uci: "d2d4", loss: 1.5 },
      { uci: "a2a4", loss: 40 },
    ];
    const random = seededRandom(5);
    const best = { best: 1, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
    for (let i = 0; i < 100; i++) {
      expect(pickHumanMove(candidates, best, random, 95).uci).toBe("e2e4");
    }
    const played = new Set<string>();
    for (let i = 0; i < 100; i++) {
      played.add(pickHumanMove(candidates, best, random, 94.9).uci);
    }
    expect([...played].sort()).toEqual(["d2d4", "e2e4", "g1f3"]);
    const blunder = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 1 };
    expect(pickHumanMove(candidates, blunder, random, 99).uci).toBe("a2a4");
  });

  it("throws without any candidate", () => {
    expect(() => pickHumanMove([], PROBABILITIES, Math.random)).toThrow();
  });

  it("draws uniformly among the candidates of the drawn category", () => {
    const random = seededRandom(7);
    const counts = new Map<string, number>();
    const blunders = {
      best: 0,
      good: 0,
      inaccuracy: 0,
      mistake: 0,
      blunder: 1,
    };
    for (let i = 0; i < 10_000; i++) {
      const { uci } = pickHumanMove(EVERY_BAND, blunders, random);
      counts.set(uci, (counts.get(uci) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual(["a2a4", "h2h4"]);
    expect(Math.abs(counts.get("h2h4")! / 10_000 - 0.5)).toBeLessThanOrEqual(
      0.02,
    );
  });

  it("follows the probabilities of the categories over 10 000 seeded moves", () => {
    const random = seededRandom(2026);
    const counts = Object.fromEntries(
      MOVE_QUALITIES.map((q) => [q, 0]),
    ) as Record<MoveQuality, number>;
    for (let i = 0; i < 10_000; i++) {
      counts[
        qualityOfLoss(pickHumanMove(EVERY_BAND, PROBABILITIES, random).loss)
      ] += 1;
    }
    for (const quality of MOVE_QUALITIES) {
      expect(
        Math.abs(counts[quality] / 10_000 - PROBABILITIES[quality]),
      ).toBeLessThanOrEqual(0.02);
    }
  });
});

describe("bestWinPercent", () => {
  it("gives the win% of the best line for the side to move", () => {
    const positionEval: PositionEval = {
      fen: "6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1",
      depth: 8,
      lines: [
        { multipv: 1, depth: 8, score: { kind: "cp", value: 0 }, pv: ["h7h6"] },
        {
          multipv: 2,
          depth: 8,
          score: { kind: "mate", value: 1 },
          pv: ["g8f8"],
        },
      ],
    };
    expect(bestWinPercent(positionEval)).toBe(50);
  });
});

describe("candidatesFromEval", () => {
  it("gives the mate distance of the side to move", () => {
    const positionEval: PositionEval = {
      fen: "6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1",
      depth: 8,
      lines: [
        {
          multipv: 1,
          depth: 8,
          score: { kind: "mate", value: -2 },
          pv: ["h7h6"],
        },
        {
          multipv: 2,
          depth: 8,
          score: { kind: "mate", value: 1 },
          pv: ["g8f8"],
        },
      ],
    };
    expect(candidatesFromEval(positionEval)).toEqual([
      { uci: "h7h6", loss: 0, mateIn: 2 },
      { uci: "g8f8", loss: 100 },
    ]);
  });

  const line = (multipv: number, uci: string, cp: number) => ({
    multipv,
    depth: 8,
    score: { kind: "cp" as const, value: cp },
    pv: [uci],
  });

  it("gives the loss of each line against the best one, for White", () => {
    const positionEval: PositionEval = {
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      depth: 8,
      lines: [line(1, "e2e4", 30), line(2, "a2a3", 0), line(3, "g2g4", -150)],
    };
    const candidates = candidatesFromEval(positionEval);
    expect(candidates.map((c) => c.uci)).toEqual(["e2e4", "a2a3", "g2g4"]);
    expect(candidates[0]!.loss).toBe(0);
    expect(candidates[1]!.loss).toBeCloseTo(2.76, 2);
    expect(candidates[2]!.loss).toBeCloseTo(16.23, 2);
  });

  it("takes the point of view of Black and handles mates", () => {
    const positionEval: PositionEval = {
      fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      depth: 8,
      lines: [
        {
          multipv: 1,
          depth: 8,
          score: { kind: "cp", value: -50 },
          pv: ["c7c5"],
        },
        {
          multipv: 2,
          depth: 8,
          score: { kind: "mate", value: 1 },
          pv: ["f7f6"],
        },
      ],
    };
    const [best, mated] = candidatesFromEval(positionEval);
    expect(best).toEqual({ uci: "c7c5", loss: 0 });
    expect(mated!.mateIn).toBeUndefined();
    expect(mated!.loss).toBeCloseTo(54.59, 2);
  });
});
