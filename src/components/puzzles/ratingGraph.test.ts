import { describe, expect, it } from "vitest";
import {
  linePath,
  RATING_GRAPH_PADDING,
  ratingPoints,
  ratingScale,
} from "./ratingGraph.ts";

describe("ratingScale", () => {
  it("spans the ratings, at least 100 points", () => {
    expect(ratingScale([1400, 1700, 1500])).toEqual({ min: 1400, max: 1700 });
    expect(ratingScale([1500, 1520])).toEqual({ min: 1460, max: 1560 });
  });
});

describe("ratingPoints", () => {
  it("puts the oldest rating on the left and the highest at the top", () => {
    const points = ratingPoints([1400, 1700, 1500], 200, 120);
    expect(points[0]).toEqual({ x: 0, y: 120 - RATING_GRAPH_PADDING });
    expect(points[1]).toEqual({ x: 100, y: RATING_GRAPH_PADDING });
    expect(points[2]?.x).toBe(200);
  });

  it("draws a single rating on the left", () => {
    expect(ratingPoints([1500], 200, 120)).toEqual([{ x: 0, y: 60 }]);
  });
});

describe("linePath", () => {
  it("joins the points", () => {
    expect(
      linePath([
        { x: 0, y: 10 },
        { x: 50.25, y: 5 },
      ]),
    ).toBe("M0.0 10.0 L50.3 5.0");
  });
});
