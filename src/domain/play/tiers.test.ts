import { describe, expect, it } from "vitest";
import { MOVE_QUALITIES, checkProbabilities } from "./humanMove.ts";
import {
  BOT_ENGINE_OPTIONS,
  BOT_TIERS,
  botDelay,
  candidateMultiPv,
  candidateSearch,
  DEFAULT_BOT_TIER,
  HUMAN_TIER_ELOS,
  HUMAN_TIER_PROBABILITIES,
  isBotTier,
  MAXIMUM_SEARCH,
  tierElo,
} from "./tiers.ts";

describe("bot tiers", () => {
  it("lists ≈ 400 to ≈ 2200 by steps of 200, then Maximum", () => {
    expect(BOT_TIERS).toEqual([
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
    ]);
    expect(
      BOT_TIERS.slice(0, -1).map((tier) => tierElo(tier as never)),
    ).toEqual([...HUMAN_TIER_ELOS]);
  });

  it("starts at ≈ 1000 and does not recognize the older tiers", () => {
    expect(DEFAULT_BOT_TIER).toBe("elo1000");
    expect(isBotTier("elo1400")).toBe(true);
    expect(isBotTier("maximum")).toBe(true);
    for (const old of [
      "beginner",
      "club",
      "master",
      "elo500",
      undefined,
      1000,
    ]) {
      expect(isBotTier(old)).toBe(false);
    }
  });

  it("plays at full strength on every tier", () => {
    expect(BOT_ENGINE_OPTIONS).toEqual({
      UCI_LimitStrength: false,
      "Skill Level": 20,
    });
    expect(MAXIMUM_SEARCH).toEqual({ movetime: 2000 });
  });
});

describe("candidate search", () => {
  it("searches every legal move at depth 8 up to ≈ 1200", () => {
    for (const elo of [400, 600, 800, 1000, 1200] as const) {
      expect(candidateSearch(elo)).toEqual({ multiPv: "all", depth: 8 });
      expect(candidateMultiPv(candidateSearch(elo), 34)).toBe(34);
    }
  });

  it("searches 8 lines at depth 12 from ≈ 1400", () => {
    for (const elo of [1400, 1600, 1800, 2000, 2200] as const) {
      expect(candidateSearch(elo)).toEqual({ multiPv: 8, depth: 12 });
      expect(candidateMultiPv(candidateSearch(elo), 34)).toBe(8);
    }
  });
});

describe("tier probabilities", () => {
  it("gives every tier probabilities summing to 1", () => {
    for (const elo of HUMAN_TIER_ELOS) {
      const probabilities = HUMAN_TIER_PROBABILITIES[elo];
      expect(Object.keys(probabilities).sort()).toEqual(
        [...MOVE_QUALITIES].sort(),
      );
      expect(() => checkProbabilities(probabilities)).not.toThrow();
    }
  });
});

describe("botDelay", () => {
  it("draws a simulated thinking time between 300 and 800 ms", () => {
    expect(botDelay(0)).toBe(300);
    expect(botDelay(0.5)).toBe(550);
    expect(botDelay(0.999999)).toBeLessThan(800);
  });
});
