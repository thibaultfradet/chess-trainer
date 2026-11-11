// Strength tiers of the bot, docs/BOT.md §1: human-like errors from ≈ 400 to
// ≈ 2200 (decisions H1 to H3), Stockfish at full strength on Maximum.
import type { QualityProbabilities } from "./humanMove.ts";

/** Elo of the tiers with human-like errors, Lichess scale (H2, H3). */
export const HUMAN_TIER_ELOS = [
  400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200,
] as const;

export type HumanTierElo = (typeof HUMAN_TIER_ELOS)[number];

/** Identifiers of the tiers, from the weakest to the strongest (H13). */
export const BOT_TIERS = [
  "elo400",
  "elo600",
  "elo800",
  "elo1000",
  "elo1200",
  "elo1400",
  "elo1600",
  "elo1800",
  "elo2000",
  "elo2200",
  "maximum",
] as const;

export type BotTier = (typeof BOT_TIERS)[number];

export type HumanTier = Exclude<BotTier, "maximum">;

/** Tier of the first visit (H6). */
export const DEFAULT_BOT_TIER: BotTier = "elo1000";

/** Whether a stored value is a tier: older identifiers are not (H6). */
export function isBotTier(value: unknown): value is BotTier {
  return (BOT_TIERS as readonly unknown[]).includes(value);
}

/** Approximate Elo of a tier with human-like errors. */
export function tierElo(tier: HumanTier): HumanTierElo {
  return Number(tier.slice("elo".length)) as HumanTierElo;
}

export type TierOptionValue = string | number | boolean;

/**
 * Options of the bot engine on every tier: full strength (H1). Set before
 * each game, the bot engine keeping its options from one game to the next.
 */
export const BOT_ENGINE_OPTIONS: Readonly<Record<string, TierOptionValue>> = {
  UCI_LimitStrength: false,
  "Skill Level": 20,
};

/** Search of the Maximum tier (H3). */
export const MAXIMUM_SEARCH = { movetime: 2000 } as const;

/**
 * Search of the candidate moves (docs/BOT.md §1): every legal move up to
 * ≈ 1200, so that a piece can be left en prise; the 8 best ones above.
 */
export type CandidateSearch =
  { multiPv: "all"; depth: number } | { multiPv: number; depth: number };

export function candidateSearch(elo: HumanTierElo): CandidateSearch {
  return elo <= 1200 ? { multiPv: "all", depth: 8 } : { multiPv: 8, depth: 12 };
}

/** Number of lines of the candidate search in a position. */
export function candidateMultiPv(
  search: CandidateSearch,
  legalMoveCount: number,
): number {
  return search.multiPv === "all" ? legalMoveCount : search.multiPv;
}

/**
 * Probabilities of the move categories of each tier (decision H1), from the
 * measure of scripts/calibrate-bots.ts that meets the targets (H19). Starting
 * point of the calibration: the share of each category in the moves of the
 * Lichess players of the tier.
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
