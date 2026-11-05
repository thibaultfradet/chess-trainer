import { describe, expect, it } from "vitest";
import type { GameRecord } from "../../services/db/schema.ts";
import {
  filterGames,
  filterParams,
  parseFilterParams,
  hasFilters,
  localDayStart,
  matchesFilters,
  NO_FILTERS,
  outcomeOf,
  type GameFilterValues,
} from "./gameFilters.ts";

function game(overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    id: "pgn:a",
    platform: "pgn",
    white: "Alice",
    black: "Bruno",
    whiteElo: null,
    blackElo: null,
    result: "1-0",
    playedAt: null,
    timeControl: null,
    timeClass: null,
    userColor: "white",
    pgn: "",
    ...overrides,
  };
}

function filters(values: Partial<GameFilterValues>): GameFilterValues {
  return { ...NO_FILTERS, ...values };
}

function local(year: number, month: number, day: number, hour = 0): number {
  return new Date(year, month - 1, day, hour).getTime();
}

describe("outcomeOf", () => {
  it("gives the result from the user's point of view", () => {
    expect(outcomeOf(game())).toBe("win");
    expect(outcomeOf(game({ userColor: "black" }))).toBe("loss");
    expect(outcomeOf(game({ result: "1/2-1/2" }))).toBe("draw");
    expect(outcomeOf(game({ result: "*" }))).toBeNull();
    expect(outcomeOf(game({ userColor: null }))).toBeNull();
  });
});

describe("matchesFilters", () => {
  it("keeps every game without filter", () => {
    expect(matchesFilters(game({ userColor: null }), NO_FILTERS)).toBe(true);
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(hasFilters(filters({ to: "2024-01-01" }))).toBe(true);
  });

  it("filters on platform and time class", () => {
    const blitz = game({ platform: "lichess", timeClass: "blitz" });
    expect(matchesFilters(blitz, filters({ platform: "lichess" }))).toBe(true);
    expect(matchesFilters(blitz, filters({ platform: "pgn" }))).toBe(false);
    expect(matchesFilters(blitz, filters({ timeClass: "blitz" }))).toBe(true);
    expect(matchesFilters(blitz, filters({ timeClass: "rapid" }))).toBe(false);
    expect(matchesFilters(game(), filters({ timeClass: "rapid" }))).toBe(false);
  });

  it("filters on the user's result, leaving out games without color", () => {
    const games = [
      game({ id: "win" }),
      game({ id: "loss", userColor: "black" }),
      game({ id: "draw", result: "1/2-1/2" }),
      game({ id: "unknown", userColor: null }),
      game({ id: "pending", result: "*" }),
    ];
    const ids = (outcome: GameFilterValues["outcome"]) =>
      filterGames(games, filters({ outcome })).map((g) => g.id);
    expect(ids(null)).toHaveLength(5);
    expect(ids("win")).toEqual(["win"]);
    expect(ids("draw")).toEqual(["draw"]);
    expect(ids("loss")).toEqual(["loss"]);
  });

  it("filters on inclusive local days", () => {
    const period = filters({ from: "2024-03-10", to: "2024-03-15" });
    const at = (playedAt: number | null) =>
      matchesFilters(game({ playedAt }), period);
    expect(at(local(2024, 3, 10))).toBe(true);
    expect(at(local(2024, 3, 15, 23))).toBe(true);
    expect(at(local(2024, 3, 9, 23))).toBe(false);
    expect(at(local(2024, 3, 16))).toBe(false);
    expect(at(null)).toBe(false);
    expect(
      matchesFilters(game({ playedAt: 0 }), filters({ to: "2024-03-15" })),
    ).toBe(true);
  });

  it("ignores an invalid date", () => {
    expect(localDayStart("2024-02-30")).toBeNull();
    expect(localDayStart("")).toBeNull();
    expect(
      matchesFilters(game({ playedAt: null }), filters({ from: "garbage" })),
    ).toBe(true);
  });
});

describe("filter query parameters", () => {
  it("round-trips the filters through the url", () => {
    const values = filters({
      platform: "chesscom",
      timeClass: "rapid",
      outcome: "loss",
      from: "2024-03-01",
      to: "2024-03-31",
    });
    const params = filterParams(values);
    expect(params.toString()).toBe(
      "plateforme=chesscom&cadence=rapide&resultat=defaite&du=2024-03-01&au=2024-03-31",
    );
    expect(parseFilterParams(params)).toEqual(values);
    expect(filterParams(NO_FILTERS).toString()).toBe("");
  });

  it("maps games against the bot to their own platform value", () => {
    const values = filters({ platform: "bot" });
    const params = filterParams(values);
    expect(params.toString()).toBe("plateforme=bot");
    expect(parseFilterParams(params)).toEqual(values);
  });

  it("ignores unknown or invalid values", () => {
    const params = new URLSearchParams(
      "plateforme=fide&cadence=blitz&resultat=gain&du=2024-13-01&au=hier&x=1",
    );
    expect(parseFilterParams(params)).toEqual(filters({ timeClass: "blitz" }));
  });
});
