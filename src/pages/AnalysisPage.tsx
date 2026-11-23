import type { Color } from "chessops";
import { opposite } from "chessops";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo } from "react";
import { useParams } from "react-router";
import { AnalysisPanel } from "../components/analysis/AnalysisPanel.tsx";
import { ReviewPanel } from "../components/analysis/ReviewPanel.tsx";
import {
  boardView,
  gameMoves,
  lineMoves,
} from "../components/analysis/review.ts";
import {
  Board,
  type BoardBadge,
  type BoardShape,
} from "../components/board/Board.tsx";
import { BoardArea } from "../components/board/BoardArea.tsx";
import { EvalBar } from "../components/board/EvalBar.tsx";
import { positionOutcome } from "../components/board/evalBar.ts";
import { PlayerStrip } from "../components/board/PlayerStrip.tsx";
import { parsePosition } from "../domain/position.ts";
import type { Score } from "../domain/types.ts";
import { gamePositions } from "../services/analysis/analyzeGame.ts";
import { evaluationsRepo } from "../services/db/evaluationsRepo.ts";
import { analysisStore, useAnalysisStore } from "../stores/analysisStore.ts";
import styles from "./AnalysisPage.module.css";

/** Placeholder of the hidden evaluation bar, while no score is known. */
const EVEN_SCORE: Score = { kind: "cp", value: 0 };

/** Loads the game, then analyses it if no analysis is stored. */
async function openGame(gameId: string): Promise<void> {
  const { load } = analysisStore.getState();
  await load(gameId);
  const { gameId: loaded, status, start } = analysisStore.getState();
  if (loaded === gameId && status === "ready") {
    await start();
  }
}

/**
 * Cached evaluation of a position at the analysis depth or deeper. A result
 * still about the previous position is dropped.
 */
function useCachedEval(fen: string | undefined, depth: number | null) {
  const evaluation = useLiveQuery(
    () =>
      fen === undefined || depth === null
        ? undefined
        : evaluationsRepo.findAtLeast(fen, depth),
    [fen, depth],
  );
  return evaluation?.fen === fen ? evaluation : undefined;
}

// Analysis page, docs/UI.md §4: the board follows the current move, a
// preview or the retry mode; the panel shows the progress, then the report.
export function AnalysisPage() {
  const { gameId = "" } = useParams();
  const game = useAnalysisStore((state) => state.game);
  const depth = useAnalysisStore((state) => state.depth);
  const ply = useAnalysisStore((state) => state.ply);
  const status = useAnalysisStore((state) => state.status);
  const progress = useAnalysisStore((state) => state.progress);
  const analysis = useAnalysisStore((state) => state.analysis);
  const preview = useAnalysisStore((state) => state.preview);
  const retry = useAnalysisStore((state) => state.retry);
  const flipped = useAnalysisStore((state) => state.flipped);
  const start = useAnalysisStore((state) => state.start);
  const cancel = useAnalysisStore((state) => state.cancel);
  const playRetry = useAnalysisStore((state) => state.playRetry);

  // One engine for the whole visit of the page, freed when leaving it.
  useEffect(() => () => analysisStore.getState().release(), []);

  useEffect(() => {
    void openGame(gameId);
  }, [gameId]);

  const positions = useMemo(
    () => (game ? gamePositions(game.initialFen, game.moves) : []),
    [game],
  );
  const moves = useMemo(
    () => (game ? gameMoves(game.initialFen, game.moves) : []),
    [game],
  );

  // Best line of the position before the current move: best move arrow,
  // template text and principal variation.
  const current = ply > 0 ? analysis?.moves[ply - 1] : undefined;
  const bestLine = useCachedEval(current?.fenBefore, depth)?.lines[0];
  const line = useMemo(
    () =>
      current && bestLine ? lineMoves(current.fenBefore, bestLine.pv) : [],
    [current, bestLine],
  );

  const view = useMemo(
    () =>
      game &&
      boardView({
        positions,
        moves: game.moves,
        classified: analysis?.moves ?? null,
        ply,
        preview,
        retry,
        bestUci: bestLine?.pv[0],
        line,
      }),
    [game, positions, analysis, ply, preview, retry, bestLine, line],
  );
  const shapes = useMemo<BoardShape[]>(
    () =>
      view?.arrow
        ? [
            {
              kind: "arrow",
              from: view.arrow[0],
              to: view.arrow[1],
              brush: "best",
            },
          ]
        : [],
    [view],
  );
  const badges = useMemo<BoardBadge[]>(
    () => (view?.badge ? [view.badge] : []),
    [view],
  );

  const score = useCachedEval(view?.fen, depth)?.lines[0]?.score;
  const outcome = view ? positionOutcome(view.fen) : null;

  const userColor: Color = game?.record.userColor ?? "white";
  const orientation = flipped ? opposite(userColor) : userColor;
  const players = game && {
    white: {
      name: game.record.white,
      elo: game.record.whiteElo ?? undefined,
    },
    black: {
      name: game.record.black,
      elo: game.record.blackElo ?? undefined,
    },
  };

  return (
    <div className={styles.page}>
      <div className={styles.boardColumn}>
        {players && view && (
          <BoardArea
            top={<PlayerStrip {...players[opposite(orientation)]} />}
            bottom={<PlayerStrip {...players[orientation]} />}
            evalBar={
              <EvalBar
                score={score ?? EVEN_SCORE}
                orientation={orientation}
                outcome={outcome}
                hidden={score === undefined && outcome === null}
              />
            }
          >
            <Board
              fen={view.fen}
              orientation={orientation}
              lastMove={view.lastMove}
              check={parsePosition(view.fen).isCheck()}
              movable={view.movable}
              shapes={shapes}
              badges={badges}
              drawingScope={gameId}
              onMove={(uci) => void playRetry(uci)}
            />
          </BoardArea>
        )}
      </div>
      <aside className={styles.panel}>
        {status === "done" && game && analysis ? (
          <ReviewPanel
            game={game}
            analysis={analysis}
            moves={moves}
            line={line}
          />
        ) : (
          <AnalysisPanel
            status={status}
            progress={progress}
            onCancel={cancel}
            onRestart={() => void start()}
            onRetry={() => void (game === null ? openGame(gameId) : start())}
          />
        )}
      </aside>
    </div>
  );
}
