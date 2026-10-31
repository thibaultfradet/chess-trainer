import { describe, expect, it } from "vitest";
import {
  flaggedSide,
  formatClock,
  isLowTime,
  newClock,
  pressClock,
  remainingTime,
  startClock,
  stopClock,
  TIME_CONTROLS,
  timeControlHeader,
  timeControlOf,
  timeToFlag,
} from "./clock.ts";

const BLITZ = { initialMs: 180_000, incrementMs: 2000 };

describe("time controls", () => {
  it("offers no clock first, then the five cadences", () => {
    expect(TIME_CONTROLS).toEqual([
      "none",
      "3+2",
      "5+0",
      "10+0",
      "15+10",
      "30+0",
    ]);
  });

  it("reads minutes and increment seconds", () => {
    expect(timeControlOf("none")).toBeNull();
    expect(timeControlOf("3+2")).toEqual(BLITZ);
    expect(timeControlOf("5+0")).toEqual({
      initialMs: 300_000,
      incrementMs: 0,
    });
    expect(timeControlOf("10+0")).toEqual({
      initialMs: 600_000,
      incrementMs: 0,
    });
    expect(timeControlOf("15+10")).toEqual({
      initialMs: 900_000,
      incrementMs: 10_000,
    });
    expect(timeControlOf("30+0")).toEqual({
      initialMs: 1_800_000,
      incrementMs: 0,
    });
  });

  it("writes the PGN header in seconds, a dash without a clock", () => {
    expect(timeControlHeader("none")).toBe("-");
    expect(timeControlHeader("3+2")).toBe("180+2");
    expect(timeControlHeader("5+0")).toBe("300+0");
    expect(timeControlHeader("15+10")).toBe("900+10");
    expect(timeControlHeader("30+0")).toBe("1800+0");
  });

  it("turns a clock red under 10 seconds", () => {
    expect(isLowTime(10_000)).toBe(false);
    expect(isLowTime(9999)).toBe(true);
    expect(isLowTime(0)).toBe(true);
  });
});

describe("clock", () => {
  it("starts stopped with the initial time on both sides", () => {
    const clock = newClock(BLITZ);
    expect(clock.running).toBeNull();
    expect(remainingTime(clock, "white", 5000)).toBe(180_000);
    expect(remainingTime(clock, "black", 5000)).toBe(180_000);
    expect(timeToFlag(clock, 5000)).toBeNull();
  });

  it("runs only the clock of the started side", () => {
    const clock = startClock(newClock(BLITZ), "white", 1000);
    expect(remainingTime(clock, "white", 4000)).toBe(177_000);
    expect(remainingTime(clock, "black", 4000)).toBe(180_000);
    expect(timeToFlag(clock, 4000)).toBe(177_000);
  });

  it("adds the increment to the mover and starts the opponent", () => {
    let clock = startClock(newClock(BLITZ), "white", 0);
    clock = pressClock(clock, "white", 10_000, BLITZ.incrementMs);
    expect(clock.running).toBe("black");
    expect(remainingTime(clock, "white", 15_000)).toBe(172_000);
    expect(remainingTime(clock, "black", 15_000)).toBe(175_000);
    clock = pressClock(clock, "black", 15_000, BLITZ.incrementMs);
    expect(clock.running).toBe("white");
    expect(remainingTime(clock, "black", 20_000)).toBe(177_000);
    expect(remainingTime(clock, "white", 20_000)).toBe(167_000);
  });

  it("adds no time without increment", () => {
    let clock = startClock(
      newClock({ initialMs: 300_000, incrementMs: 0 }),
      "white",
      0,
    );
    clock = pressClock(clock, "white", 2000, 0);
    expect(remainingTime(clock, "white", 9000)).toBe(298_000);
  });

  it("freezes both clocks when stopped", () => {
    let clock = startClock(newClock(BLITZ), "black", 0);
    clock = stopClock(clock, 30_000);
    expect(clock.running).toBeNull();
    expect(remainingTime(clock, "black", 90_000)).toBe(150_000);
    expect(stopClock(clock, 100_000)).toBe(clock);
  });

  it("flags the running side when its time runs out", () => {
    const clock = startClock(newClock(BLITZ), "white", 0);
    expect(flaggedSide(clock, 179_999)).toBeNull();
    expect(flaggedSide(clock, 180_000)).toBe("white");
    expect(remainingTime(clock, "white", 200_000)).toBe(0);
    expect(flaggedSide(stopClock(clock, 10_000), 500_000)).toBeNull();
  });
});

describe("formatClock", () => {
  it("writes minutes and seconds, rounded down", () => {
    expect(formatClock(1_800_000)).toBe("30:00");
    expect(formatClock(300_000)).toBe("5:00");
    expect(formatClock(299_999)).toBe("4:59");
    expect(formatClock(61_000)).toBe("1:01");
    expect(formatClock(10_000)).toBe("0:10");
  });

  it("adds the tenths under 10 seconds", () => {
    expect(formatClock(9999)).toBe("0:09.9");
    expect(formatClock(9750)).toBe("0:09.7");
    expect(formatClock(450)).toBe("0:00.4");
    expect(formatClock(0)).toBe("0:00.0");
    expect(formatClock(-20)).toBe("0:00.0");
  });
});
