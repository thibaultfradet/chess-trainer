// Accuracy of a move and of a game, docs/ANALYSIS.md §2.
// Port of the Lichess reference code:
// - lila `AccuracyPercent` (`fromWinPercents`, `gameAccuracy`):
//   https://github.com/lichess-org/lila/blob/master/modules/analyse/src/main/AccuracyPercent.scala
// - scalalib `Maths` (`standardDeviation`, `weightedMean`, `harmonicMean`):
//   https://github.com/lichess-org/scalalib/blob/master/lila/src/main/scala/Maths.scala
// Per-move accuracy exactly as lila `fromWinPercents` (decision A5): 100 when
// the move loses nothing, otherwise the §2 formula with the exact constants of
// lila plus a 1-point uncertainty bonus, within [0, 100].
import type { ByColor, Color } from "chessops";
import { opposite } from "chessops";

export const ACCURACY_SCALE = 103.1668100711649;
export const ACCURACY_DECAY = 0.04354415386753951;
export const ACCURACY_OFFSET = -3.166924740191411;
/** Uncertainty bonus of lila, "due to imperfect analysis". */
export const ACCURACY_UNCERTAINTY_BONUS = 1;

/** Bounds of the volatility window size, in moves. */
export const VOLATILITY_WINDOW_MIN = 2;
export const VOLATILITY_WINDOW_MAX = 8;

/** Bounds of the volatility weight (standard deviation of the win%). */
export const VOLATILITY_WEIGHT_MIN = 0.5;
export const VOLATILITY_WEIGHT_MAX = 12;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Accuracy of a move from its loss in win% points: 100 without loss. */
export function accuracyFromLoss(loss: number): number {
  if (loss <= 0) {
    return 100;
  }
  const raw =
    ACCURACY_SCALE * Math.exp(-ACCURACY_DECAY * loss) + ACCURACY_OFFSET;
  return clamp(raw + ACCURACY_UNCERTAINTY_BONUS, 0, 100);
}

/** Accuracy of a move from the mover's win% before and after it. */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  return accuracyFromLoss(Math.max(0, winBefore - winAfter));
}

/** Population standard deviation (scalalib `Maths.standardDeviation`). */
export function standardDeviation(values: readonly number[]): number {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/** Weighted mean (scalalib `Maths.weightedMean`), null without weight. */
export function weightedMean(
  pairs: readonly (readonly [value: number, weight: number])[],
): number | null {
  let sum = 0;
  let totalWeight = 0;
  for (const [value, weight] of pairs) {
    sum += value * weight;
    totalWeight += weight;
  }
  return totalWeight === 0 ? null : sum / totalWeight;
}

/**
 * Harmonic mean (scalalib `Maths.harmonicMean`): values below 1 count as 1,
 * so a 0% move does not make the mean collapse. Null when empty.
 */
export function harmonicMean(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const inverses = values.reduce((sum, v) => sum + 1 / Math.max(1, v), 0);
  return values.length / inverses;
}

/** Volatility window size: one tenth of the moves, within [2, 8]. */
export function volatilityWindowSize(moveCount: number): number {
  return clamp(
    Math.floor(moveCount / 10),
    VOLATILITY_WINDOW_MIN,
    VOLATILITY_WINDOW_MAX,
  );
}

/**
 * Volatility weight of each move: standard deviation of the win% over a
 * sliding window, within [0.5, 12]. The first moves reuse the first window,
 * as in lila (`List.fill(...) ::: sliding(...)`).
 */
export function volatilityWeights(
  whiteWinPercents: readonly number[],
): number[] {
  const moveCount = whiteWinPercents.length - 1;
  if (moveCount < 1) {
    return [];
  }
  const size = volatilityWindowSize(moveCount);
  const first = whiteWinPercents.slice(0, size);
  const windows: (readonly number[])[] = [];
  const padding = Math.min(size, whiteWinPercents.length) - 2;
  for (let i = 0; i < padding; i++) {
    windows.push(first);
  }
  if (whiteWinPercents.length <= size) {
    windows.push(first);
  } else {
    for (let i = 0; i + size <= whiteWinPercents.length; i++) {
      windows.push(whiteWinPercents.slice(i, i + size));
    }
  }
  return windows.map((window) =>
    clamp(
      standardDeviation(window),
      VOLATILITY_WEIGHT_MIN,
      VOLATILITY_WEIGHT_MAX,
    ),
  );
}

export interface GameAccuracyInput {
  /** White's win% for each of the n + 1 positions of the game. */
  whiteWinPercents: readonly number[];
  /** Side to move in the initial position. */
  startColor: Color;
  /** Indexes of the moves excluded from the accuracy (Forced moves). */
  excludedMoves?: ReadonlySet<number>;
}

/**
 * Accuracy of each player: mean of the volatility-weighted mean and of the
 * harmonic mean of the move accuracies. Null for a player without any
 * counted move.
 */
export function gameAccuracy({
  whiteWinPercents,
  startColor,
  excludedMoves = new Set(),
}: GameAccuracyInput): ByColor<number | null> {
  const weights = volatilityWeights(whiteWinPercents);
  const moves: ByColor<[accuracy: number, weight: number][]> = {
    white: [],
    black: [],
  };
  weights.forEach((weight, i) => {
    if (excludedMoves.has(i)) {
      return;
    }
    const color = i % 2 === 0 ? startColor : opposite(startColor);
    const before = whiteWinPercents[i]!;
    const after = whiteWinPercents[i + 1]!;
    const accuracy =
      color === "white"
        ? moveAccuracy(before, after)
        : moveAccuracy(100 - before, 100 - after);
    moves[color].push([accuracy, weight]);
  });

  const colorAccuracy = (color: Color): number | null => {
    const weighted = weightedMean(moves[color]);
    const harmonic = harmonicMean(moves[color].map(([accuracy]) => accuracy));
    return weighted === null || harmonic === null
      ? null
      : (weighted + harmonic) / 2;
  };
  return { white: colorAccuracy("white"), black: colorAccuracy("black") };
}
