import { describe, expect, it } from "vitest";
import { whiteWinPercent } from "../../domain/winPercent.ts";
import {
  evalAdvantage,
  evalBarWhiteShare,
  formatEvalLabel,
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
