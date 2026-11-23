import { describe, expect, it } from "vitest";
import {
  DIFFICULTY_OFFSETS,
  isPuzzleDifficulty,
  pickRandom,
  ratingWindows,
  targetRating,
} from "./selection.ts";

describe("targetRating", () => {
  it("shifts the rounded rating by the difficulty", () => {
    expect(targetRating(1500.4, "normal")).toBe(1500);
    expect(targetRating(1500, "easiest")).toBe(900);
    expect(targetRating(1500, "easier")).toBe(1200);
    expect(targetRating(1500, "harder")).toBe(1800);
    expect(targetRating(1500, "hardest")).toBe(2100);
  });

  it("stays within the ratings of the puzzles", () => {
    expect(targetRating(700, "easiest")).toBe(400);
    expect(targetRating(2800, "hardest")).toBe(2999);
  });

  it("uses the lichess offsets", () => {
    expect(Object.values(DIFFICULTY_OFFSETS)).toEqual([
      -600, -300, 0, 300, 600,
    ]);
  });
});

describe("ratingWindows", () => {
  it("widens by 100 points until every rating is covered", () => {
    const windows = ratingWindows(1500);
    expect(windows[0]).toEqual({ min: 1400, max: 1600 });
    expect(windows[1]).toEqual({ min: 1300, max: 1700 });
    expect(windows.at(-1)).toEqual({ min: 400, max: 2999 });
    expect(windows).toHaveLength(15);
  });

  it("clips the windows at the bounds", () => {
    expect(ratingWindows(450)[0]).toEqual({ min: 400, max: 550 });
    expect(ratingWindows(2999)[0]).toEqual({ min: 2899, max: 2999 });
  });
});

describe("pickRandom", () => {
  it("picks with the random number, undefined in an empty list", () => {
    expect(pickRandom(["a", "b", "c"], () => 0)).toBe("a");
    expect(pickRandom(["a", "b", "c"], () => 0.99)).toBe("c");
    expect(pickRandom([], () => 0.5)).toBeUndefined();
  });
});

describe("isPuzzleDifficulty", () => {
  it("accepts the five levels only", () => {
    expect(isPuzzleDifficulty("harder")).toBe(true);
    expect(isPuzzleDifficulty("impossible")).toBe(false);
  });
});
