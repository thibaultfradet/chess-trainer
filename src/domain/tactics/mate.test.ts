import { describe, expect, it } from "vitest";
import { parsePosition } from "../position.ts";
import type { EngineLine, Score } from "../types.ts";
import { findImminentMate, isBackRankMate } from "./mate.ts";

const line = (score: Score, pv: string[]): EngineLine => ({
  multipv: 1,
  depth: 18,
  score,
  pv,
});

/** After 1. f3 e5 2. g4: Black mates with ...Qh4. */
const FOOLS_MATE =
  "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";

describe("findImminentMate", () => {
  it("finds a back-rank mate for White", () => {
    // Ra1-a8#: the pawns f7, g7 and h7 lock the king g8 in.
    expect(
      findImminentMate(
        "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
        line({ kind: "mate", value: 1 }, ["a1a8"]),
      ),
    ).toEqual({
      type: "imminentMate",
      winner: "white",
      moves: 1,
      backRank: true,
    });
  });

  it("finds a back-rank mate for Black", () => {
    // ...Ra8-a1#: the pawns f2, g2 and h2 lock the king g1 in.
    expect(
      findImminentMate(
        "r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1",
        line({ kind: "mate", value: -1 }, ["a8a1"]),
      ),
    ).toEqual({
      type: "imminentMate",
      winner: "black",
      moves: 1,
      backRank: true,
    });
  });

  it("finds a mate that is not a back-rank mate", () => {
    // ...Qd8-h4#: the king e1 could flee to f2 but for the queen.
    expect(
      findImminentMate(FOOLS_MATE, line({ kind: "mate", value: -1 }, ["d8h4"])),
    ).toEqual({
      type: "imminentMate",
      winner: "black",
      moves: 1,
      backRank: false,
    });
  });

  it("accepts a mate in 5", () => {
    // The line is not played out: no mating position, no back-rank mate.
    expect(
      findImminentMate(FOOLS_MATE, line({ kind: "mate", value: 5 }, [])),
    ).toEqual({
      type: "imminentMate",
      winner: "white",
      moves: 5,
      backRank: false,
    });
  });

  it("ignores a mate in 6 or more", () => {
    // Same position, mate announced in 6 moves.
    expect(
      findImminentMate(FOOLS_MATE, line({ kind: "mate", value: -6 }, ["d8h4"])),
    ).toBeNull();
  });

  it("ignores a centipawn score", () => {
    // Initial position, +0.3.
    expect(
      findImminentMate(
        "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        line({ kind: "cp", value: 30 }, ["e2e4"]),
      ),
    ).toBeNull();
  });
});

describe("isBackRankMate", () => {
  it("accepts a king in the corner behind two pawns", () => {
    // Ra8#: the king h8 is locked in by g7 and h7.
    expect(
      isBackRankMate(parsePosition("R6k/6pp/8/8/8/8/8/6K1 b - - 0 1")),
    ).toBe(true);
  });

  it("rejects a mate on the first rank with a free square in front", () => {
    // Fool's mate: f2 is empty, the queen h4 covers it.
    expect(
      isBackRankMate(
        parsePosition(
          "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
        ),
      ),
    ).toBe(false);
  });

  it("rejects a check that is not mate", () => {
    // Ra8+: the king escapes to h7, as h7 is empty.
    expect(
      isBackRankMate(parsePosition("R5k1/5pp1/8/8/8/8/8/6K1 b - - 0 1")),
    ).toBe(false);
  });
});
