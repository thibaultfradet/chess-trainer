import { describe, expect, it } from "vitest";
import {
  CP_CEILING,
  povWinPercent,
  whiteWinPercent,
  winPercentFor,
  winPercentFromCp,
} from "./winPercent.ts";

// Reference values computed by hand from
// 50 + 50 × (2 / (1 + exp(−0.00368208 × cp)) − 1).
describe("winPercentFromCp (§1 formula)", () => {
  it("gives 50 for an equal position (cp 0)", () => {
    expect(winPercentFromCp(0)).toBe(50);
  });

  it("matches hand-computed values", () => {
    expect(winPercentFromCp(100)).toBeCloseTo(59.1026, 3);
    expect(winPercentFromCp(-100)).toBeCloseTo(40.8974, 3);
    expect(winPercentFromCp(300)).toBeCloseTo(75.1126, 3);
    expect(winPercentFromCp(1000)).toBeCloseTo(97.5447, 3);
    expect(winPercentFromCp(-1000)).toBeCloseTo(2.4553, 3);
  });

  it("is symmetric: win%(cp) + win%(-cp) = 100", () => {
    for (const cp of [1, 37, 250, 999]) {
      expect(winPercentFromCp(cp) + winPercentFromCp(-cp)).toBeCloseTo(100, 10);
    }
  });

  it("clamps cp to ±1000 before the computation", () => {
    expect(CP_CEILING).toBe(1000);
    expect(winPercentFromCp(1001)).toBe(winPercentFromCp(1000));
    expect(winPercentFromCp(5000)).toBe(winPercentFromCp(1000));
    expect(winPercentFromCp(-5000)).toBe(winPercentFromCp(-1000));
    expect(winPercentFromCp(999)).toBeLessThan(winPercentFromCp(1000));
  });
});

describe("whiteWinPercent", () => {
  it("uses the cp formula for cp scores", () => {
    expect(whiteWinPercent({ kind: "cp", value: 100 })).toBe(
      winPercentFromCp(100),
    );
  });

  it("gives 100 for a mate by White", () => {
    expect(whiteWinPercent({ kind: "mate", value: 1 })).toBe(100);
    expect(whiteWinPercent({ kind: "mate", value: 25 })).toBe(100);
  });

  it("gives 0 for a mate by Black", () => {
    expect(whiteWinPercent({ kind: "mate", value: -1 })).toBe(0);
    expect(whiteWinPercent({ kind: "mate", value: -12 })).toBe(0);
  });

  it("rejects a mate score of 0", () => {
    expect(() => whiteWinPercent({ kind: "mate", value: 0 })).toThrow(
      RangeError,
    );
  });
});

describe("point of view conversion", () => {
  it("keeps White's win% and mirrors it for Black", () => {
    expect(povWinPercent(70, "white")).toBe(70);
    expect(povWinPercent(70, "black")).toBe(30);
  });

  it("gives a mate for the player 100 and a mate against the player 0", () => {
    expect(winPercentFor({ kind: "mate", value: 3 }, "white")).toBe(100);
    expect(winPercentFor({ kind: "mate", value: 3 }, "black")).toBe(0);
    expect(winPercentFor({ kind: "mate", value: -3 }, "black")).toBe(100);
    expect(winPercentFor({ kind: "mate", value: -3 }, "white")).toBe(0);
  });

  it("converts cp scores to the player's point of view", () => {
    expect(winPercentFor({ kind: "cp", value: 100 }, "black")).toBeCloseTo(
      40.8974,
      3,
    );
  });
});
