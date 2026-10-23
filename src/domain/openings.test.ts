import { describe, expect, it } from "vitest";
import { INITIAL_FEN, makeFen } from "chessops/fen";
import { parsePosition, playUci } from "./position.ts";
import { isBookPosition, lookupOpening } from "./openings.ts";

function fenAfter(ucis: string[]): string {
  const pos = parsePosition(INITIAL_FEN);
  for (const uci of ucis) {
    playUci(pos, uci);
  }
  return makeFen(pos.toSetup());
}

describe("lookupOpening", () => {
  it("finds the Ruy Lopez (Spanish Game) after 1.e4 e5 2.Nf3 Nc6 3.Bb5", () => {
    const fen = fenAfter(["e2e4", "e7e5", "g1f3", "b8c6", "f1b5"]);
    expect(lookupOpening(fen)).toEqual({ eco: "C60", name: "Ruy Lopez" });
    expect(isBookPosition(fen)).toBe(true);
  });

  it("finds a position reached by transposition", () => {
    // 1.Nf3 Nc6 2.e4 e5 3.Bb5 reaches the same position.
    const fen = fenAfter(["g1f3", "b8c6", "e2e4", "e7e5", "f1b5"]);
    expect(lookupOpening(fen)).toEqual({ eco: "C60", name: "Ruy Lopez" });
  });

  it("ignores move counters", () => {
    const fen = fenAfter(["e2e4", "e7e5", "g1f3", "b8c6", "f1b5"]);
    const otherCounters = `${fen.split(" ").slice(0, 4).join(" ")} 42 99`;
    expect(otherCounters).not.toBe(fen);
    expect(lookupOpening(otherCounters)).toEqual({
      eco: "C60",
      name: "Ruy Lopez",
    });
  });

  it("names an intermediate position after the closest named position", () => {
    // Amar Opening: Paris Gambit, Gent Gambit (1. Nh3 d5 2. g3 e5 3. f4 Bxh3
    // 4. Bxh3 exf4 5. O-O fxg3 6. hxg3): 4...exf4 is not a named position.
    const fen = fenAfter([
      "g1h3",
      "d7d5",
      "g2g3",
      "e7e5",
      "f2f4",
      "c8h3",
      "f1h3",
      "e5f4",
    ]);
    expect(isBookPosition(fen)).toBe(true);
    expect(lookupOpening(fen)?.name).toMatch(/^Amar Opening: Paris Gambit/);
  });

  it("returns null for a position out of the book", () => {
    // 1.e4 e5 2.Ke2 Ke7 3.Ke1 Ke8 4.Ke2 Ke7 5.h4: beyond any book line.
    const fen = fenAfter([
      "e2e4",
      "e7e5",
      "e1e2",
      "e8e7",
      "e2e1",
      "e7e8",
      "e1e2",
      "e8e7",
      "h2h4",
    ]);
    expect(lookupOpening(fen)).toBeNull();
    expect(isBookPosition(fen)).toBe(false);
  });

  it("does not index the initial position", () => {
    expect(isBookPosition(INITIAL_FEN)).toBe(false);
  });
});
