import { INITIAL_FEN } from "chessops/fen";
import { useEffect, useMemo, useRef } from "react";
import { fr } from "../../i18n/fr.ts";
import { gameMoves, moveRows, type GameMove } from "../analysis/review.ts";
import styles from "./PlayMoveList.module.css";

export interface PlayMoveListProps {
  /** Moves from the initial position, UCI. */
  moves: readonly string[];
}

// Moves of the game in progress, docs/UI.md §6 and decisions J4, J5: two
// columns as on the analysis page, display only, last move highlighted and
// kept in view.
export function PlayMoveList({ moves }: PlayMoveListProps) {
  const rows = useMemo(() => moveRows(gameMoves(INITIAL_FEN, moves)), [moves]);
  const lastRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    lastRef.current?.scrollIntoView({ block: "nearest" });
  }, [moves.length]);

  const cell = (move: GameMove | null) => {
    if (!move) {
      return <span />;
    }
    const last = move.ply === moves.length;
    return (
      <span
        ref={last ? lastRef : undefined}
        className={last ? `${styles.move} ${styles.last}` : styles.move}
        aria-current={last || undefined}
      >
        {move.san}
      </span>
    );
  };

  return (
    <ol className={styles.list} aria-label={fr.pages.play.moves}>
      {rows.map((row) => (
        <li key={row.fullmoves} className={styles.row}>
          <span className={styles.number}>{row.fullmoves}.</span>
          {cell(row.white)}
          {cell(row.black)}
        </li>
      ))}
    </ol>
  );
}
