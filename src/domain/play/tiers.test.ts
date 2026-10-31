import { describe, expect, it } from "vitest";
import {
  BOT_TIERS,
  botDelay,
  TIER_ELO,
  TIER_ENGINE_OPTIONS,
  TIER_SEARCH_LIMITS,
} from "./tiers.ts";

describe("bot tiers", () => {
  it("lists the nine tiers from the weakest to the strongest", () => {
    expect(BOT_TIERS).toEqual([
      "beginner",
      "novice",
      "amateur",
      "intermediate",
      "club",
      "advanced",
      "expert",
      "master",
      "maximum",
    ]);
    const elos = BOT_TIERS.map((tier) => TIER_ELO[tier]);
    expect(elos).toEqual([400, 700, 1000, 1350, 1600, 1900, 2200, 2500, 3500]);
  });

  it("uses the skill level below the Stockfish Elo floor", () => {
    expect(TIER_ENGINE_OPTIONS.beginner).toEqual({
      UCI_LimitStrength: false,
      "Skill Level": 0,
    });
    expect(TIER_ENGINE_OPTIONS.novice).toEqual({
      UCI_LimitStrength: false,
      "Skill Level": 2,
    });
    expect(TIER_ENGINE_OPTIONS.amateur).toEqual({
      UCI_LimitStrength: false,
      "Skill Level": 5,
    });
  });

  it("limits the strength to the Elo of the middle tiers", () => {
    const limited = {
      intermediate: 1350,
      club: 1600,
      advanced: 1900,
      expert: 2200,
      master: 2500,
    } as const;
    for (const [tier, elo] of Object.entries(limited)) {
      expect(TIER_ENGINE_OPTIONS[tier as keyof typeof limited]).toEqual({
        UCI_LimitStrength: true,
        UCI_Elo: elo,
        "Skill Level": 20,
      });
    }
  });

  it("plays at full strength on the maximum tier", () => {
    expect(TIER_ENGINE_OPTIONS.maximum).toEqual({
      UCI_LimitStrength: false,
      "Skill Level": 20,
    });
  });
});

describe("tier search limits", () => {
  it("searches to a fixed depth on the two lowest tiers", () => {
    expect(TIER_SEARCH_LIMITS.beginner).toEqual({ depth: 1 });
    expect(TIER_SEARCH_LIMITS.novice).toEqual({ depth: 3 });
  });

  it("searches for a fixed time on the other tiers", () => {
    expect(TIER_SEARCH_LIMITS.amateur).toEqual({ movetime: 200 });
    for (const tier of [
      "intermediate",
      "club",
      "advanced",
      "expert",
      "master",
    ] as const) {
      expect(TIER_SEARCH_LIMITS[tier]).toEqual({ movetime: 1000 });
    }
    expect(TIER_SEARCH_LIMITS.maximum).toEqual({ movetime: 2000 });
  });
});

describe("botDelay", () => {
  it("draws a simulated thinking time between 300 and 800 ms", () => {
    expect(botDelay(0)).toBe(300);
    expect(botDelay(0.5)).toBe(550);
    expect(botDelay(0.999999)).toBeLessThan(800);
  });
});
