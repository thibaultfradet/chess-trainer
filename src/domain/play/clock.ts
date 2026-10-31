// Chess clock of a game against the bot, docs/BOT.md §2 and docs/UI.md §6.
// Times are in milliseconds; `now` comes from a monotonic clock.
import type { Color } from "chessops";
import { opposite } from "chessops";

/** Time controls offered before the game, "none" first (no clock). */
export const TIME_CONTROLS = [
  "none",
  "3+2",
  "5+0",
  "10+0",
  "15+10",
  "30+0",
] as const;

export type TimeControlId = (typeof TIME_CONTROLS)[number];

export interface TimeControl {
  /** Initial time of each side. */
  initialMs: number;
  /** Time added to a side after each of its moves. */
  incrementMs: number;
}

/** Initial time and increment of a time control, null without a clock. */
export function timeControlOf(id: TimeControlId): TimeControl | null {
  if (id === "none") {
    return null;
  }
  const [minutes, seconds] = id.split("+").map(Number) as [number, number];
  return { initialMs: minutes * 60_000, incrementMs: seconds * 1000 };
}

/** PGN `TimeControl` header: `180+2`, or `-` without a clock (B20). */
export function timeControlHeader(id: TimeControlId): string {
  const control = timeControlOf(id);
  if (control === null) {
    return "-";
  }
  return `${control.initialMs / 1000}+${control.incrementMs / 1000}`;
}

/** A clock shown below this remaining time is red. */
export const LOW_TIME_MS = 10_000;

export function isLowTime(remainingMs: number): boolean {
  return remainingMs < LOW_TIME_MS;
}

/** `4:59`, with tenths below 10 seconds: `0:09.7` (decision J8). */
export function formatClock(remainingMs: number): string {
  const ms = Math.max(0, remainingMs);
  if (isLowTime(ms)) {
    const tenths = Math.floor(ms / 100);
    const seconds = String(Math.floor(tenths / 10)).padStart(2, "0");
    return `0:${seconds}.${tenths % 10}`;
  }
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export interface ClockState {
  /** Remaining time of each side when its clock last stopped. */
  remaining: Record<Color, number>;
  /** Side whose clock runs, null when both are stopped. */
  running: Color | null;
  /** Time at which the running clock was started. */
  since: number;
}

export function newClock(control: TimeControl): ClockState {
  return {
    remaining: { white: control.initialMs, black: control.initialMs },
    running: null,
    since: 0,
  };
}

/** Remaining time of a side at `now`, never below zero. */
export function remainingTime(
  clock: ClockState,
  color: Color,
  now: number,
): number {
  const stored = clock.remaining[color];
  if (clock.running !== color) {
    return stored;
  }
  return Math.max(0, stored - (now - clock.since));
}

/** Stops both clocks at `now`. */
export function stopClock(clock: ClockState, now: number): ClockState {
  const { running } = clock;
  if (running === null) {
    return clock;
  }
  return {
    remaining: {
      ...clock.remaining,
      [running]: remainingTime(clock, running, now),
    },
    running: null,
    since: now,
  };
}

/** Starts the clock of `color` at `now`, stopping the other one. */
export function startClock(
  clock: ClockState,
  color: Color,
  now: number,
): ClockState {
  return { ...stopClock(clock, now), running: color, since: now };
}

/**
 * After a move of `mover` at `now`: its clock stops and gains the
 * increment, the opponent's clock starts.
 */
export function pressClock(
  clock: ClockState,
  mover: Color,
  now: number,
  incrementMs: number,
): ClockState {
  const stopped = stopClock(clock, now);
  return {
    remaining: {
      ...stopped.remaining,
      [mover]: stopped.remaining[mover] + incrementMs,
    },
    running: opposite(mover),
    since: now,
  };
}

/** Side whose time has run out at `now`, null if none. */
export function flaggedSide(clock: ClockState, now: number): Color | null {
  const { running } = clock;
  if (running !== null && remainingTime(clock, running, now) <= 0) {
    return running;
  }
  return null;
}

/** Time left before the running side runs out, null when stopped. */
export function timeToFlag(clock: ClockState, now: number): number | null {
  const { running } = clock;
  return running === null ? null : remainingTime(clock, running, now);
}
