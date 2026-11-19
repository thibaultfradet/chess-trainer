import { describe, expect, it } from "vitest";
import {
  displayedRating,
  glicko2Update,
  INITIAL_PUZZLE_RATING,
  MAX_DEVIATION,
  MIN_DEVIATION,
  ratingAfterPuzzle,
  ratingChange,
} from "./rating.ts";

describe("glicko2Update", () => {
  it("matches the worked example of Glickman's paper (tau = 0.5)", () => {
    const after = glicko2Update(
      { rating: 1500, deviation: 200, volatility: 0.06 },
      [
        { opponent: { rating: 1400, deviation: 30 }, score: 1 },
        { opponent: { rating: 1550, deviation: 100 }, score: 0 },
        { opponent: { rating: 1700, deviation: 300 }, score: 0 },
      ],
      0.5,
    );
    expect(after.rating).toBeCloseTo(1464.06, 1);
    expect(after.deviation).toBeCloseTo(151.52, 1);
    expect(after.volatility).toBeCloseTo(0.05999, 4);
  });

  it("leaves the rating unchanged without any game", () => {
    expect(glicko2Update(INITIAL_PUZZLE_RATING, [])).toBe(
      INITIAL_PUZZLE_RATING,
    );
  });

  it("keeps the deviation within its bounds", () => {
    const certain = glicko2Update(
      { rating: 1500, deviation: 20, volatility: 0.01 },
      [{ opponent: { rating: 1500, deviation: 75 }, score: 1 }],
    );
    expect(certain.deviation).toBe(MIN_DEVIATION);
    // An opponent of unknown strength teaches almost nothing.
    const unknown = glicko2Update(
      { ...INITIAL_PUZZLE_RATING, deviation: 600 },
      [{ opponent: { rating: 1500, deviation: 10_000 }, score: 1 }],
    );
    expect(unknown.deviation).toBe(MAX_DEVIATION);
  });

  it("settles around 60 points of deviation after many puzzles", () => {
    let rating = INITIAL_PUZZLE_RATING;
    for (let i = 0; i < 200; i++) {
      rating = ratingAfterPuzzle(
        rating,
        { rating: 1500, ratingDeviation: 75 },
        i % 2 === 0,
      );
    }
    expect(rating.deviation).toBeGreaterThan(MIN_DEVIATION);
    expect(rating.deviation).toBeLessThan(90);
  });
});

describe("ratingAfterPuzzle", () => {
  const puzzle = { rating: 1500, ratingDeviation: 75 };

  it("raises the rating after a success and lowers it after a failure", () => {
    const success = ratingAfterPuzzle(INITIAL_PUZZLE_RATING, puzzle, true);
    const failure = ratingAfterPuzzle(INITIAL_PUZZLE_RATING, puzzle, false);
    expect(success.rating).toBeGreaterThan(1500);
    expect(failure.rating).toBeLessThan(1500);
    expect(success.rating - 1500).toBeCloseTo(1500 - failure.rating, 6);
  });

  it("moves less once the rating is reliable", () => {
    const settled = { rating: 1500, deviation: 60, volatility: 0.06 };
    const fresh = ratingAfterPuzzle(INITIAL_PUZZLE_RATING, puzzle, true);
    const known = ratingAfterPuzzle(settled, puzzle, true);
    expect(known.rating - 1500).toBeLessThan(fresh.rating - 1500);
  });

  it("gains more for beating a harder puzzle", () => {
    const settled = { rating: 1500, deviation: 80, volatility: 0.06 };
    const easy = ratingAfterPuzzle(
      settled,
      { rating: 1200, ratingDeviation: 75 },
      true,
    );
    const hard = ratingAfterPuzzle(
      settled,
      { rating: 1800, ratingDeviation: 75 },
      true,
    );
    expect(hard.rating).toBeGreaterThan(easy.rating);
  });
});

describe("displayedRating and ratingChange", () => {
  it("rounds the ratings before comparing them", () => {
    expect(displayedRating({ rating: 1512.5 })).toBe(1513);
    expect(ratingChange({ rating: 1500.4 }, { rating: 1512.6 })).toBe(13);
    expect(ratingChange({ rating: 1500.6 }, { rating: 1491.4 })).toBe(-10);
  });
});
