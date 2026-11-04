import { describe, expect, it } from "vitest";
import { moveSquares, nextHintStep, type HintStep } from "./hint.ts";

describe("nextHintStep", () => {
  it("goes from nothing to the square, then to the move", () => {
    const steps: HintStep[] = [0];
    for (let i = 0; i < 3; i++) {
      steps.push(nextHintStep(steps.at(-1) ?? 0));
    }
    expect(steps).toEqual([0, 1, 2, 2]);
  });
});

describe("moveSquares", () => {
  it("gives the start and destination squares", () => {
    expect(moveSquares("g1f3")).toEqual({ from: "g1", to: "f3" });
    expect(moveSquares("e7e8q")).toEqual({ from: "e7", to: "e8" });
    expect(moveSquares("e1g1")).toEqual({ from: "e1", to: "g1" });
  });

  it("rejects what is not a move", () => {
    expect(() => moveSquares("Q@e4")).toThrow();
    expect(() => moveSquares("zz")).toThrow();
  });
});
