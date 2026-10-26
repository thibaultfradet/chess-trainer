import { describe, expect, it } from "vitest";
import { whiteWinPercent } from "../../domain/winPercent.ts";
import {
  evalAdvantage,
  evalBarDisplay,
  evalBarWhiteShare,
  formatEvalLabel,
  positionOutcome,
} from "./evalBar.ts";

describe("evalBarWhiteShare", () => {
  it("fills half of the bar on an equal position", () => {
    expect(evalBarWhiteShare({ kind: "cp", value: 0 })).toBe(0.5);
  });

  it("follows the win% of White", () => {
    for (const value of [-800, -250, -40, 35, 130, 600]) {
      const score = { kind: "cp", value } as const;
      expect(evalBarWhiteShare(score)).toBeCloseTo(
        whiteWinPercent(score) / 100,
        10,
      );
    }
  });

  it("grows with the advantage of White", () => {
    const shares = [-500, -100, 0, 100, 500].map((value) =>
      evalBarWhiteShare({ kind: "cp", value }),
    );
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(evalBarWhiteShare({ kind: "cp", value: 130 })).toBeCloseTo(
      0.6174,
      3,
    );
  });

  it("fills or empties the bar on a mate", () => {
    expect(evalBarWhiteShare({ kind: "mate", value: 4 })).toBe(1);
    expect(evalBarWhiteShare({ kind: "mate", value: -2 })).toBe(0);
  });

  it("stays within the bar on huge scores", () => {
    expect(evalBarWhiteShare({ kind: "cp", value: 5000 })).toBeLessThan(1);
    expect(evalBarWhiteShare({ kind: "cp", value: -5000 })).toBeGreaterThan(0);
  });
});

describe("evalAdvantage", () => {
  it("returns the side ahead, White when equal", () => {
    expect(evalAdvantage({ kind: "cp", value: 12 })).toBe("white");
    expect(evalAdvantage({ kind: "cp", value: 0 })).toBe("white");
    expect(evalAdvantage({ kind: "cp", value: -12 })).toBe("black");
    expect(evalAdvantage({ kind: "mate", value: -3 })).toBe("black");
  });
});

describe("formatEvalLabel", () => {
  it("writes pawns with one decimal and a sign", () => {
    expect(formatEvalLabel({ kind: "cp", value: 130 })).toBe("+1.3");
    expect(formatEvalLabel({ kind: "cp", value: -84 })).toBe("-0.8");
    expect(formatEvalLabel({ kind: "cp", value: 1250 })).toBe("+12.5");
  });

  it("writes 0.0 when the rounded value is zero", () => {
    expect(formatEvalLabel({ kind: "cp", value: 0 })).toBe("0.0");
    expect(formatEvalLabel({ kind: "cp", value: -4 })).toBe("0.0");
  });

  it("writes mates as M and the number of moves", () => {
    expect(formatEvalLabel({ kind: "mate", value: 4 })).toBe("M4");
    expect(formatEvalLabel({ kind: "mate", value: -2 })).toBe("M2");
  });
});

describe("positionOutcome", () => {
  it("gives the winner of a checkmate", () => {
    // 1. f3 e5 2. g4 Qh4#
    expect(
      positionOutcome(
        "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
      ),
    ).toBe("black");
    // Scholar's mate.
    expect(
      positionOutcome(
        "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4",
      ),
    ).toBe("white");
  });

  it("gives a draw on a stalemate", () => {
    expect(positionOutcome("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).toBe("draw");
  });

  it("is null while the game goes on", () => {
    expect(
      positionOutcome(
        "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      ),
    ).toBeNull();
  });
});

describe("evalBarDisplay", () => {
  const score = { kind: "cp", value: 130 } as const;

  it("shows the score while the game goes on", () => {
    expect(evalBarDisplay(score)).toEqual({
      whiteShare: evalBarWhiteShare(score),
      label: "+1.3",
      advantage: "white",
    });
    expect(evalBarDisplay(score, null).label).toBe("+1.3");
  });

  it("fills the bar for the winner of a finished game", () => {
    expect(evalBarDisplay(score, "white")).toEqual({
      whiteShare: 1,
      label: "1-0",
      advantage: "white",
    });
    expect(evalBarDisplay(score, "black")).toEqual({
      whiteShare: 0,
      label: "0-1",
      advantage: "black",
    });
  });

  it("fills half of the bar on a stalemate", () => {
    expect(evalBarDisplay(score, "draw")).toEqual({
      whiteShare: 0.5,
      label: "½-½",
      advantage: "white",
    });
  });
});
