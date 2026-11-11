// Strength tiers of the bot, docs/BOT.md §1 and decision B1. Stockfish does
// not accept `UCI_Elo` below about 1320: the lowest tiers use `Skill Level`.
import type { QualityProbabilities } from "./humanMove.ts";

export const BOT_TIERS = [
  "beginner",
  "novice",
  "amateur",
  "intermediate",
  "club",
  "advanced",
  "expert",
  "master",
  "maximum",
] as const;

export type BotTier = (typeof BOT_TIERS)[number];

/** Approximate Elo shown with each tier (CCRL scale, not online human Elo). */
export const TIER_ELO: Record<BotTier, number> = {
  beginner: 400,
  novice: 700,
  amateur: 1000,
  intermediate: 1350,
  club: 1600,
  advanced: 1900,
  expert: 2200,
  master: 2500,
  maximum: 3500,
};

export type TierOptionValue = string | number | boolean;

/** Full strength: no Elo limit, highest skill level. */
const FULL_STRENGTH = { UCI_LimitStrength: false, "Skill Level": 20 };

function skillLevel(level: number): Record<string, TierOptionValue> {
  return { UCI_LimitStrength: false, "Skill Level": level };
}

function limitedElo(elo: number): Record<string, TierOptionValue> {
  return { ...FULL_STRENGTH, UCI_LimitStrength: true, UCI_Elo: elo };
}

/**
 * UCI options of each tier. Every tier sets both `UCI_LimitStrength` and
 * `Skill Level`: the bot engine keeps its options from one game to the next.
 */
export const TIER_ENGINE_OPTIONS: Record<
  BotTier,
  Readonly<Record<string, TierOptionValue>>
> = {
  beginner: skillLevel(0),
  novice: skillLevel(2),
  amateur: skillLevel(5),
  intermediate: limitedElo(1350),
  club: limitedElo(1600),
  advanced: limitedElo(1900),
  expert: limitedElo(2200),
  master: limitedElo(2500),
  maximum: FULL_STRENGTH,
};

/** Search of a bot move: a fixed depth or a fixed time in milliseconds. */
export type TierSearchLimit = { depth: number } | { movetime: number };

/**
 * Search limit of each tier. The Elo-limited tiers pick their move at a
 * depth set by the Elo: more time changes nothing (decision B6).
 */
export const TIER_SEARCH_LIMITS: Record<BotTier, TierSearchLimit> = {
  beginner: { depth: 1 },
  novice: { depth: 3 },
  amateur: { movetime: 200 },
  intermediate: { movetime: 1000 },
  club: { movetime: 1000 },
  advanced: { movetime: 1000 },
  expert: { movetime: 1000 },
  master: { movetime: 1000 },
  maximum: { movetime: 2000 },
};

/** Bounds of the simulated thinking time of the bot (docs/BOT.md §2). */
export const BOT_DELAY_MIN_MS = 300;
export const BOT_DELAY_MAX_MS = 800;

/**
 * Simulated thinking time drawn from `random` in [0, 1): the bot plays at
 * the end of this time or of its search, whichever comes last (B7).
 */
export function botDelay(random: number): number {
  return BOT_DELAY_MIN_MS + random * (BOT_DELAY_MAX_MS - BOT_DELAY_MIN_MS);
}

/** Elo of the tiers with human-like errors (decisions H2 and H3). */
export const HUMAN_TIER_ELOS = [
  400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200,
] as const;

export type HumanTierElo = (typeof HUMAN_TIER_ELOS)[number];

/** Options of the bot engine with human-like errors: full strength (H1). */
export const HUMAN_TIER_ENGINE_OPTIONS = FULL_STRENGTH;

/**
 * Search of the candidate moves (docs/BOT.md §1): every legal move up to
 * ≈ 1200, so that a piece can be left en prise; the 8 best ones above.
 */
export type CandidateSearch =
  { multiPv: "all"; depth: number } | { multiPv: number; depth: number };

export function candidateSearch(elo: HumanTierElo): CandidateSearch {
  return elo <= 1200 ? { multiPv: "all", depth: 8 } : { multiPv: 8, depth: 12 };
}

/**
 * Probabilities of the move categories of each tier (decision H1), set by
 * scripts/calibrate-bots.ts. Starting point: the share of each category in
 * the moves of the Lichess players of the tier (docs/BOT.md §1).
 */
export const HUMAN_TIER_PROBABILITIES: Record<
  HumanTierElo,
  QualityProbabilities
> = {
  400: {
    best: 0.67,
    good: 0.03,
    inaccuracy: 0.035,
    mistake: 0.035,
    blunder: 0.23,
  },
  600: {
    best: 0.63,
    good: 0.04,
    inaccuracy: 0.08,
    mistake: 0.07,
    blunder: 0.18,
  },
  800: {
    best: 0.68,
    good: 0.04,
    inaccuracy: 0.07,
    mistake: 0.06,
    blunder: 0.15,
  },
  1000: {
    best: 0.68,
    good: 0.05,
    inaccuracy: 0.08,
    mistake: 0.07,
    blunder: 0.12,
  },
  1200: {
    best: 0.81,
    good: 0.01,
    inaccuracy: 0.025,
    mistake: 0.025,
    blunder: 0.13,
  },
  1400: {
    best: 0.65,
    good: 0.15,
    inaccuracy: 0.09,
    mistake: 0.06,
    blunder: 0.05,
  },
  1600: {
    best: 0.66,
    good: 0.15,
    inaccuracy: 0.09,
    mistake: 0.055,
    blunder: 0.045,
  },
  1800: {
    best: 0.675,
    good: 0.145,
    inaccuracy: 0.09,
    mistake: 0.05,
    blunder: 0.04,
  },
  2000: {
    best: 0.695,
    good: 0.145,
    inaccuracy: 0.08,
    mistake: 0.045,
    blunder: 0.035,
  },
  2200: {
    best: 0.72,
    good: 0.14,
    inaccuracy: 0.075,
    mistake: 0.04,
    blunder: 0.025,
  },
};
