import { describe, expect, it } from "vitest";
import {
  ratingSeries,
  recentAttempts,
  themeStats,
  type AttemptSummary,
} from "./history.ts";

function attempt(
  playedAt: number,
  success: boolean,
  themes: AttemptSummary["themes"],
  before = 1500,
  after = 1510,
): AttemptSummary {
  return {
    puzzleId: `p${playedAt}`,
    playedAt,
    success,
    puzzleRating: 1500,
    themes,
    ratingBefore: { rating: before },
    ratingAfter: { rating: after },
  };
}

describe("themeStats", () => {
  it("lists the themes with enough attempts, weakest first", () => {
    const attempts = [
      attempt(1, true, ["fork", "short"]),
      attempt(2, false, ["fork"]),
      attempt(3, true, ["pin", "short"]),
      attempt(4, false, ["pin"]),
      attempt(5, false, ["pin"]),
    ];
    expect(themeStats(attempts, 2)).toEqual([
      { theme: "pin", attempts: 3, successes: 1, rate: 1 / 3 },
      { theme: "fork", attempts: 2, successes: 1, rate: 0.5 },
      { theme: "short", attempts: 2, successes: 2, rate: 1 },
    ]);
  });

  it("hides the themes with fewer than 5 attempts by default", () => {
    const attempts = [1, 2, 3, 4].map((i) => attempt(i, true, ["fork"]));
    expect(themeStats(attempts)).toEqual([]);
    expect(themeStats([...attempts, attempt(5, false, ["fork"])])).toHaveLength(
      1,
    );
  });
});

describe("ratingSeries", () => {
  it("starts with the rating before the first attempt", () => {
    expect(
      ratingSeries([
        attempt(1, true, [], 1500, 1580),
        attempt(2, false, [], 1580, 1540),
      ]),
    ).toEqual([1500, 1580, 1540]);
    expect(ratingSeries([])).toEqual([]);
  });
});

describe("recentAttempts", () => {
  it("lists the latest attempts first, up to the limit", () => {
    const attempts = [
      attempt(1, true, []),
      attempt(3, true, []),
      attempt(2, true, []),
    ];
    expect(recentAttempts(attempts, 2).map((a) => a.playedAt)).toEqual([3, 2]);
  });
});
