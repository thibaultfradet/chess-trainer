import { useEffect, useMemo } from "react";
import { Board } from "../components/board/Board.tsx";
import { BoardArea } from "../components/board/BoardArea.tsx";
import { EvalBar } from "../components/board/EvalBar.tsx";
import { positionOutcome } from "../components/board/evalBar.ts";
import { PuzzlePanel } from "../components/puzzles/PuzzlePanel.tsx";
import {
  bestMoveShapes,
  moveHighlight,
  puzzleHintShapes,
} from "../components/puzzles/puzzleView.ts";
import { parsePosition } from "../domain/position.ts";
import type { Score } from "../domain/types.ts";
import {
  boardFen,
  boardLastMove,
  boardOrientation,
  expectedMove,
  puzzleSolver,
  puzzleStore,
  usePuzzleStore,
} from "../stores/puzzleStore.ts";
import styles from "./PuzzlesPage.module.css";

/** Placeholder of the hidden evaluation bar. */
const EVEN_SCORE: Score = { kind: "cp", value: 0 };

// Puzzles page (docs/PUZZLES.md §4): lichess puzzles with an adaptive
// rating, hints, solution, analysis with Stockfish and history.
export function PuzzlesPage() {
  const data = usePuzzleStore((state) => state.data);
  const phase = usePuzzleStore((state) => state.phase);
  const fen = usePuzzleStore(boardFen);
  const lastMoveUci = usePuzzleStore(boardLastMove);
  const orientation = usePuzzleStore(boardOrientation);
  const solver = usePuzzleStore(puzzleSolver);
  const expected = usePuzzleStore(expectedMove);
  const hintStep = usePuzzleStore((state) => state.hintStep);
  const analysis = usePuzzleStore((state) => state.analysis);
  // Each puzzle starts without the drawings of the previous one.
  const puzzleId = usePuzzleStore((state) => state.puzzle?.id);
  const { move } = puzzleStore.getState();

  useEffect(() => {
    void puzzleStore.getState().init();
    return () => puzzleStore.getState().release();
  }, []);

  const position = useMemo(
    () => (fen === "" ? null : parsePosition(fen)),
    [fen],
  );
  const lastMove = useMemo(() => moveHighlight(lastMoveUci), [lastMoveUci]);
  const evaluation = analysis?.evaluation ?? null;
  const shapes = useMemo(
    () =>
      analysis
        ? bestMoveShapes(evaluation, fen)
        : puzzleHintShapes(hintStep, expected),
    [analysis, evaluation, fen, hintStep, expected],
  );
  const score =
    evaluation && evaluation.fen === fen ? evaluation.score : undefined;
  const outcome = analysis && fen !== "" ? positionOutcome(fen) : null;
  const movable = analysis
    ? (position?.turn ?? null)
    : phase === "solving"
      ? solver
      : null;

  return (
    <div className={styles.page}>
      <div className={styles.boardColumn}>
        {data === "ready" && position && (
          <BoardArea
            top={null}
            bottom={null}
            evalBar={
              <EvalBar
                score={score ?? EVEN_SCORE}
                orientation={orientation}
                outcome={outcome}
                hidden={!analysis || (score === undefined && !outcome)}
              />
            }
          >
            <Board
              fen={fen}
              orientation={orientation}
              lastMove={lastMove}
              check={position.isCheck()}
              movable={movable}
              shapes={shapes}
              drawingScope={puzzleId}
              onMove={move}
            />
          </BoardArea>
        )}
      </div>
      <aside className={styles.panel}>
        <PuzzlePanel />
      </aside>
    </div>
  );
}
