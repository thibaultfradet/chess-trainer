// Strength tiers of the bot, docs/BOT.md §1 and decision B1. Stockfish does
// not accept `UCI_Elo` below about 1320: the lowest tiers use `Skill Level`.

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
