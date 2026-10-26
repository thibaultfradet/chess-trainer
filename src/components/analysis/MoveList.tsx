import { useEffect, useRef } from "react";
import type { Classification } from "../../domain/types.ts";
import { ClassificationIcon } from "../../icons/ClassificationIcon.tsx";
import styles from "./MoveList.module.css";
import type { GameMove, MoveRow } from "./review.ts";

/** Cell of a move missing from its row (a game started by Black). */
const MISSING_MOVE = "…";

export interface MoveListProps {
  rows: readonly MoveRow[];
  /** Classification of each move, by move index. */
  classifications: readonly Classification[];
  /** Current position. */
  ply: number;
  onSelect(ply: number): void;
}

// Moves of the game on two columns, docs/UI.md §4 and decision R14: icon
// on the left of each move, current move highlighted and kept in view.
export function MoveList({
  rows,
  classifications,
  ply,
  onSelect,
}: MoveListProps) {
  const currentRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "nearest" });
  }, [ply]);

  const cell = (move: GameMove | null) => {
    if (!move) {
      return <span className={styles.missing}>{MISSING_MOVE}</span>;
    }
    const current = move.ply === ply;
    const classification = classifications[move.ply - 1];
    return (
      <button
        ref={current ? currentRef : undefined}
        type="button"
        className={current ? `${styles.move} ${styles.current}` : styles.move}
        aria-current={current || undefined}
        onClick={() => onSelect(move.ply)}
      >
        {classification && (
          <ClassificationIcon classification={classification} />
        )}
        {move.san}
      </button>
    );
  };

  return (
    <ol className={styles.list}>
      {rows.map((row) => (
        <li key={row.fullmoves} className={styles.row}>
          <span className={styles.number}>{row.fullmoves}.</span>
          {cell(row.white)}
          {row.black ? cell(row.black) : <span />}
        </li>
      ))}
    </ol>
  );
}
