import { describe, expect, it } from "vitest";
import {
  accuracyFromLoss,
  gameAccuracy,
  harmonicMean,
  moveAccuracy,
  standardDeviation,
  volatilityWeights,
  volatilityWindowSize,
  weightedMean,
} from "./accuracy.ts";

// Expected values computed by hand from the lila formula (decision A5):
// accuracy = clamp(103.1668 × exp(−0.04354 × loss) − 3.1669 + 1, 0, 100),
// and 100 when the move loses nothing.
const ACC = {
  loss2: 92.395376,
  loss5: 80.8153,
  loss10: 64.579828,
  loss20: 41.016819,
  loss30: 25.772048,
  loss40: 15.909002,
  loss80: 1.000171,
};

describe("accuracyFromLoss (§2 formula, lila code: decision A5)", () => {
  it("gives exactly 100 to a move without loss", () => {
    expect(accuracyFromLoss(0)).toBe(100);
    expect(accuracyFromLoss(-10)).toBe(100);
  });

  it("matches hand-computed values, uncertainty bonus of 1 included", () => {
    expect(accuracyFromLoss(2)).toBeCloseTo(ACC.loss2, 5);
    expect(accuracyFromLoss(5)).toBeCloseTo(ACC.loss5, 5);
    expect(accuracyFromLoss(10)).toBeCloseTo(ACC.loss10, 5);
    expect(accuracyFromLoss(20)).toBeCloseTo(ACC.loss20, 5);
    expect(accuracyFromLoss(30)).toBeCloseTo(ACC.loss30, 5);
    expect(accuracyFromLoss(40)).toBeCloseTo(ACC.loss40, 5);
    expect(accuracyFromLoss(80)).toBeCloseTo(ACC.loss80, 5);
  });

  it("is clamped to [0, 100]", () => {
    // 103.1668 × exp(−0.04354 × 0.01) − 3.1669 + 1 ≈ 100.96 → 100.
    expect(accuracyFromLoss(0.01)).toBe(100);
    expect(accuracyFromLoss(100)).toBe(0);
  });
});

describe("moveAccuracy", () => {
  it("uses loss = winBefore − winAfter, 100 when winAfter ≥ winBefore", () => {
    expect(moveAccuracy(70, 60)).toBeCloseTo(ACC.loss10, 5);
    expect(moveAccuracy(60, 70)).toBe(100);
    expect(moveAccuracy(60, 60)).toBe(100);
  });
});

describe("statistics helpers (scalalib Maths)", () => {
  it("standardDeviation is the population standard deviation", () => {
    expect(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
    expect(standardDeviation([50, 40])).toBe(5);
  });

  it("weightedMean weights each value, null without weight", () => {
    expect(
      weightedMean([
        [10, 1],
        [40, 2],
      ]),
    ).toBe(30);
    expect(weightedMean([])).toBeNull();
    expect(weightedMean([[10, 0]])).toBeNull();
  });

  it("harmonicMean counts values below 1 as 1, null when empty", () => {
    expect(harmonicMean([50, 100])).toBeCloseTo(66.666667, 5);
    // 2 / (1/1 + 1/100)
    expect(harmonicMean([0, 100])).toBeCloseTo(1.980198, 5);
    expect(harmonicMean([])).toBeNull();
  });
});

describe("volatility windows", () => {
  it("uses one tenth of the moves, within [2, 8]", () => {
    expect(volatilityWindowSize(1)).toBe(2);
    expect(volatilityWindowSize(29)).toBe(2);
    expect(volatilityWindowSize(30)).toBe(3);
    expect(volatilityWindowSize(59)).toBe(5);
    expect(volatilityWindowSize(80)).toBe(8);
    expect(volatilityWindowSize(200)).toBe(8);
  });

  it("gives one weight per move: std dev of the window within [0.5, 12]", () => {
    // Window size 2: std dev of two values = half their difference.
    expect(volatilityWeights([50, 40, 70, 30, 35])).toEqual([5, 12, 12, 2.5]);
    expect(volatilityWeights([50, 50, 50])).toEqual([0.5, 0.5]);
  });

  it("repeats the first window for the first moves when the size exceeds 2", () => {
    // 30 moves: window size 3, so 1 padding window then 29 sliding windows.
    const wins: number[] = Array.from({ length: 31 }, (_, i) =>
      i % 2 === 0 ? 50 : 56,
    );
    wins[0] = 44;
    const weights = volatilityWeights(wins);
    expect(weights).toHaveLength(30);
    expect(weights[0]).toBe(weights[1]);
    expect(weights[0]).toBeCloseTo(standardDeviation([44, 56, 50]), 10);
    expect(weights[2]).toBeCloseTo(standardDeviation([56, 50, 56]), 10);
  });

  it("uses the whole game as a single window when it is shorter", () => {
    expect(volatilityWeights([50, 60])).toEqual([5]);
    expect(volatilityWeights([50])).toEqual([]);
  });
});

describe("gameAccuracy (Lichess algorithm)", () => {
  // White win% series: 50 → 40 → 70 → 30 → 35, White to move first.
  // Move 0 (White): loss 10, weight 5.   Move 1 (Black): loss 30, weight 12.
  // Move 2 (White): loss 40, weight 12.  Move 3 (Black): loss 5, weight 2.5.
  const whiteWinPercents = [50, 40, 70, 30, 35];

  it("averages the weighted mean and the harmonic mean", () => {
    const result = gameAccuracy({ whiteWinPercents, startColor: "white" });
    // White: weighted (64.579828×5 + 15.909002×12) / 17 = 30.223951,
    // harmonic 2 / (1/64.579828 + 1/15.909002) = 25.529023.
    expect(result.white).toBeCloseTo((30.223951 + 25.529023) / 2, 4);
    // Black: weighted (25.772048×12 + 80.8153×2.5) / 14.5 = 35.262264,
    // harmonic 2 / (1/25.772048 + 1/80.8153) = 39.081107.
    expect(result.black).toBeCloseTo((35.262264 + 39.081107) / 2, 4);
  });

  it("gives 100 to both players when nothing changes", () => {
    const result = gameAccuracy({
      whiteWinPercents: [50, 50, 50, 50, 50],
      startColor: "white",
    });
    expect(result.white).toBe(100);
    expect(result.black).toBe(100);
  });

  it("assigns the first move to the side to move in the initial position", () => {
    const result = gameAccuracy({ whiteWinPercents, startColor: "black" });
    // Move 0 is now Black's: Black's win% goes 50 → 60 (no loss), etc.
    // Black: moves 0 (loss 0, weight 5) and 2 (loss 0, weight 12).
    expect(result.black).toBe(100);
    // White: moves 1 (40 → 70, no loss, weight 12) and 3 (30 → 35, no loss).
    expect(result.white).toBe(100);
  });

  it("excludes Forced moves from the accuracy", () => {
    const result = gameAccuracy({
      whiteWinPercents,
      startColor: "white",
      excludedMoves: new Set([1]),
    });
    // Black only keeps move 3 (loss 5).
    expect(result.black).toBeCloseTo(ACC.loss5, 4);
    expect(result.white).toBeCloseTo((30.223951 + 25.529023) / 2, 4);
  });

  it("gives null to a player without any counted move", () => {
    const result = gameAccuracy({
      whiteWinPercents: [50, 45],
      startColor: "white",
    });
    expect(result.white).toBeCloseTo(accuracyFromLoss(5), 10);
    expect(result.black).toBeNull();
  });
});
