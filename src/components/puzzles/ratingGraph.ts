// Geometry of the rating curve of the history tab (in-house SVG, like the
// evaluation graph).

/** Height of the graph (px). */
export const RATING_GRAPH_HEIGHT = 120;

/** Room above and below the curve (px). */
export const RATING_GRAPH_PADDING = 10;

/** Smallest rating range shown, so a flat curve stays readable. */
export const RATING_GRAPH_MIN_RANGE = 100;

export interface GraphPoint {
  x: number;
  y: number;
}

export interface RatingScale {
  min: number;
  max: number;
}

/** Ratings shown at the bottom and top of the graph. */
export function ratingScale(series: readonly number[]): RatingScale {
  if (series.length === 0) {
    return { min: 0, max: RATING_GRAPH_MIN_RANGE };
  }
  let min = Math.min(...series);
  let max = Math.max(...series);
  const missing = RATING_GRAPH_MIN_RANGE - (max - min);
  if (missing > 0) {
    min -= missing / 2;
    max += missing / 2;
  }
  return { min, max };
}

/** Points of the curve, oldest on the left. */
export function ratingPoints(
  series: readonly number[],
  width: number,
  height: number = RATING_GRAPH_HEIGHT,
): GraphPoint[] {
  const { min, max } = ratingScale(series);
  const last = Math.max(1, series.length - 1);
  const inner = height - 2 * RATING_GRAPH_PADDING;
  return series.map((rating, index) => ({
    x: (index / last) * width,
    y: RATING_GRAPH_PADDING + ((max - rating) / (max - min)) * inner,
  }));
}

/** SVG path of the curve. */
export function linePath(points: readonly GraphPoint[]): string {
  return points
    .map(
      ({ x, y }, index) =>
        `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`,
    )
    .join(" ");
}
