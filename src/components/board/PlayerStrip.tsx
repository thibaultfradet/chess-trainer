import type { ReactNode } from "react";
import styles from "./PlayerStrip.module.css";

export interface PlayerStripProps {
  name: string;
  elo?: number;
  /** Clock shown on the right (Play mode). */
  clock?: ReactNode;
}

// Player strip above or below the board, docs/UI.md §3.
export function PlayerStrip({ name, elo, clock }: PlayerStripProps) {
  return (
    <div className={styles.strip}>
      <span className={styles.name}>{name}</span>
      {elo !== undefined && <span className={styles.elo}>({elo})</span>}
      {clock !== undefined && <div className={styles.clock}>{clock}</div>}
    </div>
  );
}
