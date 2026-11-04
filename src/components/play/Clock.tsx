import type { Color } from "chessops";
import { useEffect, useState } from "react";
import {
  formatClock,
  isLowTime,
  remainingTime,
  type ClockState,
} from "../../domain/play/clock.ts";
import styles from "./Clock.module.css";

/** Refresh period of a running clock: tenths are shown under 10 s. */
const TICK_MS = 100;

/** Monotonic time, refreshed every `TICK_MS` while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = window.setInterval(() => setNow(performance.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

export interface ClockProps {
  clock: ClockState;
  color: Color;
}

// Clock of a player strip, docs/UI.md §6 and decisions J8, J9: the running
// clock is highlighted, a clock under 10 s is red.
export function Clock({ clock, color }: ClockProps) {
  const running = clock.running === color;
  const now = useNow(running);
  // `now` may predate the start of the clock until the next tick.
  const remaining = remainingTime(clock, color, Math.max(now, clock.since));
  const classes = [
    styles.clock,
    running && styles.running,
    isLowTime(remaining) && styles.low,
  ];
  return (
    <span role="timer" className={classes.filter(Boolean).join(" ")}>
      {formatClock(remaining)}
    </span>
  );
}
