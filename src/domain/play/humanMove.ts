// Human-like move choice of the bot (decision H1 of docs/BOT.md): the engine
// gives the candidate moves with their loss of win% against the best one, the
// tier draws a quality category, then a candidate of that category.
import type { Color } from "chessops";
import { LOSS_THRESHOLDS } from "../classify.ts";
import type { PositionEval } from "../types.ts";
import { winPercentFor } from "../winPercent.ts";

/** A move the bot may play. */
export interface Candidate {
  /** Move, UCI. */
  uci: string;
  /** Loss of win% (points) against the best candidate, ≥ 0. */
  loss: number;
  /** Moves to deliver mate for the side to move, when the move mates. */
  mateIn?: number;
}

/**
 * Quality categories drawn by the bot, from the least to the most severe.
 * Their loss bands are those of the classification (docs/ANALYSIS.md §3):
 * best (Meilleur / Très bon) ≤ 2, good 2–5, inaccuracy 5–10, mistake 10–20,
 * blunder > 20.
 */
export const MOVE_QUALITIES = [
  "best",
  "good",
  "inaccuracy",
  "mistake",
  "blunder",
] as const;

export type MoveQuality = (typeof MOVE_QUALITIES)[number];

/** Probability of each category; they sum to 1. */
export type QualityProbabilities = Readonly<Record<MoveQuality, number>>;

/** Largest loss of each category; the last one has no bound. */
const MAX_LOSS: Record<MoveQuality, number> = {
  best: LOSS_THRESHOLDS.veryGood,
  good: LOSS_THRESHOLDS.good,
  inaccuracy: LOSS_THRESHOLDS.inaccuracy,
  mistake: LOSS_THRESHOLDS.mistake,
  blunder: Infinity,
};

/** Tolerance on the sum of the probabilities. */
const SUM_TOLERANCE = 1e-9;

/** Index of the category of a loss in `MOVE_QUALITIES`. */
function qualityIndex(loss: number): number {
  return MOVE_QUALITIES.findIndex((quality) => loss <= MAX_LOSS[quality]);
}

/** Category of a loss of win%. */
export function qualityOfLoss(loss: number): MoveQuality {
  return MOVE_QUALITIES[qualityIndex(loss)]!;
}

/** Throws unless every probability is ≥ 0 and they sum to 1. */
export function checkProbabilities(probabilities: QualityProbabilities): void {
  let sum = 0;
  for (const quality of MOVE_QUALITIES) {
    const p = probabilities[quality];
    if (!(p >= 0)) {
      throw new RangeError(`Invalid probability for ${quality}: ${p}`);
    }
    sum += p;
  }
  if (Math.abs(sum - 1) > SUM_TOLERANCE) {
    throw new RangeError(`Probabilities sum to ${sum}, not 1`);
  }
}

/** Draws a category; `random` returns a number in [0, 1). */
export function drawQuality(
  probabilities: QualityProbabilities,
  random: () => number,
): MoveQuality {
  checkProbabilities(probabilities);
  const r = random();
  let cumulated = 0;
  let last: MoveQuality = "best";
  for (const quality of MOVE_QUALITIES) {
    const p = probabilities[quality];
    if (p === 0) {
      continue;
    }
    cumulated += p;
    last = quality;
    if (r < cumulated) {
      return quality;
    }
  }
  // Rounding of the sum: the last possible category.
  return last;
}

/** Uniform draw of one element of a non-empty list. */
function drawOne<T>(items: readonly T[], random: () => number): T {
  return items[
    Math.min(items.length - 1, Math.floor(random() * items.length))
  ]!;
}

/**
 * Candidates of the category, or, when there is none, the candidate whose
 * loss is the closest to the band: first among the less severe categories
 * (largest loss below the band), then among the more severe ones (smallest
 * loss above). Several candidates with that same loss are all returned.
 */
export function candidatesOfQuality(
  candidates: readonly Candidate[],
  quality: MoveQuality,
): Candidate[] {
  const target = MOVE_QUALITIES.indexOf(quality);
  const inBand = candidates.filter((c) => qualityIndex(c.loss) === target);
  if (inBand.length > 0) {
    return inBand;
  }
  const below = candidates.filter((c) => qualityIndex(c.loss) < target);
  if (below.length > 0) {
    const closest = Math.max(...below.map((c) => c.loss));
    return below.filter((c) => c.loss === closest);
  }
  const above = candidates.filter((c) => qualityIndex(c.loss) > target);
  const closest = Math.min(...above.map((c) => c.loss));
  return above.filter((c) => c.loss === closest);
}

/** Candidate that mates the fastest, if any (decision H12). */
export function shortestMate(
  candidates: readonly Candidate[],
): Candidate | undefined {
  let shortest: Candidate | undefined;
  for (const candidate of candidates) {
    if (
      candidate.mateIn !== undefined &&
      (shortest?.mateIn === undefined || candidate.mateIn < shortest.mateIn)
    ) {
      shortest = candidate;
    }
  }
  return shortest;
}

/**
 * Win% of the best move from which the position is decided: the bot of the
 * best category then plays the best move (decision H16).
 */
export const DECIDED_WIN_PERCENT = 95;

/**
 * Move of the bot: draws a category with the probabilities of its tier,
 * then a candidate of that category, uniformly. When the best category is
 * drawn, the shortest mate is played if any (H12), otherwise the best move
 * if `bestWin`, the win% of the best move for the side to move, shows a
 * decided position (H16). A single legal move is played without any draw.
 */
export function pickHumanMove(
  candidates: readonly Candidate[],
  probabilities: QualityProbabilities,
  random: () => number,
  bestWin?: number,
): Candidate {
  const [first] = candidates;
  if (!first) {
    throw new Error("No candidate move");
  }
  if (candidates.length === 1) {
    return first;
  }
  const quality = drawQuality(probabilities, random);
  if (quality === "best") {
    const mate = shortestMate(candidates);
    if (mate) {
      return mate;
    }
    if (bestWin !== undefined && bestWin >= DECIDED_WIN_PERCENT) {
      return candidates.reduce((best, c) => (c.loss < best.loss ? c : best));
    }
  }
  return drawOne(candidatesOfQuality(candidates, quality), random);
}

function sideToMove(positionEval: PositionEval): Color {
  return positionEval.fen.split(" ")[1] === "b" ? "black" : "white";
}

/** Win% of the best line of a search, for the side to move. */
export function bestWinPercent(positionEval: PositionEval): number {
  const turn = sideToMove(positionEval);
  return Math.max(
    ...positionEval.lines.map((line) => winPercentFor(line.score, turn)),
  );
}

/**
 * Candidates of a MultiPV search: the first move of each line, with its loss
 * of win% against the best line, for the side to move, and its mate distance
 * when it mates.
 */
export function candidatesFromEval(positionEval: PositionEval): Candidate[] {
  const turn = sideToMove(positionEval);
  const lines = positionEval.lines.filter((line) => line.pv.length > 0);
  const wins = lines.map((line) => winPercentFor(line.score, turn));
  const best = Math.max(...wins);
  return lines.map((line, i) => {
    const candidate: Candidate = {
      uci: line.pv[0]!,
      loss: Math.max(0, best - wins[i]!),
    };
    // Scores are from White's point of view: a mate for the side to move.
    const mateIn =
      line.score.kind === "mate"
        ? turn === "white"
          ? line.score.value
          : -line.score.value
        : 0;
    if (mateIn > 0) {
      candidate.mateIn = mateIn;
    }
    return candidate;
  });
}

/**
 * Seeded pseudo-random generator (mulberry32), returning numbers in [0, 1):
 * reproducible draws for the tests and the calibration.
 */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
