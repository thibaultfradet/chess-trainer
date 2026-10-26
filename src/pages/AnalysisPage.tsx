import type { Color, SquareName } from "chessops";
import { opposite } from "chessops";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo } from "react";
import { useParams } from "react-router";
import { AnalysisPanel } from "../components/analysis/AnalysisPanel.tsx";
import { Board } from "../components/board/Board.tsx";
import { BoardArea } from "../components/board/BoardArea.tsx";
import { EvalBar } from "../components/board/EvalBar.tsx";
import { PlayerStrip } from "../components/board/PlayerStrip.tsx";
import { parsePosition } from "../domain/position.ts";
import type { Score } from "../domain/types.ts";
import { gamePositions } from "../services/analysis/analyzeGame.ts";
import { evaluationsRepo } from "../services/db/evaluationsRepo.ts";
import { analysisStore, useAnalysisStore } from "../stores/analysisStore.ts";
import styles from "./AnalysisPage.module.css";

/** Placeholder of the hidden evaluation bar, while no score is known. */
const EVEN_SCORE: Score = { kind: "cp", value: 0 };

function squaresOf(uci: string): [SquareName, SquareName] {
  return [uci.slice(0, 2) as SquareName, uci.slice(2, 4) as SquareName];
}

/** Loads the game, then analyses it if no analysis is stored. */
async function openGame(gameId: string): Promise<void> {
  const { load } = analysisStore.getState();
  await load(gameId);
  const { gameId: loaded, status, start } = analysisStore.getState();
  if (loaded === gameId && status === "ready") {
    await start();
  }
}

// Analysis page, docs/UI.md §4. The report itself is ticket 2.3: the panel
// shows the progress, then a raw summary.
export function AnalysisPage() {
  const { gameId = "" } = useParams();
  const game = useAnalysisStore((state) => state.game);
  const depth = useAnalysisStore((state) => state.depth);
  const ply = useAnalysisStore((state) => state.ply);
  const status = useAnalysisStore((state) => state.status);
  const progress = useAnalysisStore((state) => state.progress);
  const analysis = useAnalysisStore((state) => state.analysis);
  const start = useAnalysisStore((state) => state.start);
  const cancel = useAnalysisStore((state) => state.cancel);

  // One engine for the whole visit of the page, freed when leaving it.
  useEffect(() => () => analysisStore.getState().release(), []);

  useEffect(() => {
    void openGame(gameId);
  }, [gameId]);

  const positions = useMemo(
    () => (game ? gamePositions(game.initialFen, game.moves) : []),
    [game],
  );
  const fen = positions[ply];
  const evaluation = useLiveQuery(
    () =>
      fen === undefined || depth === null
        ? undefined
        : evaluationsRepo.findAtLeast(fen, depth),
    [fen, depth],
  );
  const score = evaluation?.lines[0]?.score;

  const orientation: Color = game?.record.userColor ?? "white";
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
  const lastUci = ply > 0 ? game?.moves[ply - 1] : undefined;

  return (
    <div className={styles.page}>
      <div className={styles.boardColumn}>
        {players && fen !== undefined && (
          <BoardArea
            top={<PlayerStrip {...players[opposite(orientation)]} />}
            bottom={<PlayerStrip {...players[orientation]} />}
            evalBar={
              <EvalBar
                score={score ?? EVEN_SCORE}
                orientation={orientation}
                hidden={score === undefined}
              />
            }
          >
            <Board
              fen={fen}
              orientation={orientation}
              lastMove={lastUci === undefined ? undefined : squaresOf(lastUci)}
              check={parsePosition(fen).isCheck()}
              movable={null}
            />
          </BoardArea>
        )}
      </div>
      <aside className={styles.panel}>
        <AnalysisPanel
          status={status}
          progress={progress}
          analysis={analysis}
          onCancel={cancel}
          onRestart={() => void start()}
          onRetry={() => void (game === null ? openGame(gameId) : start())}
        />
      </aside>
    </div>
  );
}
