import type { Color } from "chessops";
import { opposite } from "chessops";
import { useEffect, useMemo, useState } from "react";
import { Board } from "../components/board/Board.tsx";
import { BoardArea } from "../components/board/BoardArea.tsx";
import { EvalBar } from "../components/board/EvalBar.tsx";
import { positionOutcome } from "../components/board/evalBar.ts";
import { PlayerStrip } from "../components/board/PlayerStrip.tsx";
import { Button } from "../components/common/Button.tsx";
import { Modal } from "../components/common/Modal.tsx";
import { Clock } from "../components/play/Clock.tsx";
import { GamePanel } from "../components/play/GamePanel.tsx";
import {
  causeText,
  hintShapes,
  lastMoveSquares,
  resultTitle,
} from "../components/play/playView.ts";
import { ResultActions } from "../components/play/ResultActions.tsx";
import { SetupPanel } from "../components/play/SetupPanel.tsx";
import { useLeaveGuard } from "../components/play/useLeaveGuard.ts";
import {
  newClock,
  timeControlOf,
  type ClockState,
} from "../domain/play/clock.ts";
import { parsePosition } from "../domain/position.ts";
import type { Score } from "../domain/types.ts";
import { fr } from "../i18n/fr.ts";
import { botPlayerName } from "../services/play/botGame.ts";
import {
  currentFen,
  playStore,
  sideToMove,
  usePlayStore,
} from "../stores/playStore.ts";
import styles from "./PlayPage.module.css";

const labels = fr.pages.play;

/** Placeholder of the hidden evaluation bar, while no score is known. */
const EVEN_SCORE: Score = { kind: "cp", value: 0 };

// Play page, docs/UI.md §6 and docs/BOT.md: setup, game against the bot
// with clocks, hints, undos and evaluation bar, then the result.
export function PlayPage() {
  const status = usePlayStore((state) => state.status);
  const setup = usePlayStore((state) => state.setup);
  const userName = usePlayStore((state) => state.userName);
  const game = usePlayStore((state) => state.game);
  const fens = usePlayStore((state) => state.fens);
  const moves = usePlayStore((state) => state.moves);
  const clock = usePlayStore((state) => state.clock);
  const evaluation = usePlayStore((state) => state.evaluation);
  const evalVisible = usePlayStore((state) => state.evalVisible);
  const flipped = usePlayStore((state) => state.flipped);
  const hintStep = usePlayStore((state) => state.hintStep);
  const bestMove = usePlayStore((state) => state.bestMove);
  const end = usePlayStore((state) => state.end);
  const resultOpen = usePlayStore((state) => state.resultOpen);
  const { move, resign, closeResult } = playStore.getState();
  const [confirmResign, setConfirmResign] = useState(false);
  const leave = useLeaveGuard(status === "playing");

  // The engines live as long as the page.
  useEffect(() => {
    void playStore.getState().init();
    return () => playStore.getState().release();
  }, []);

  const fen = currentFen({ fens });
  // Before the game, White's side for « Aléatoire » (decision J3).
  const userColor: Color =
    game?.userColor ?? (setup.color === "black" ? "black" : "white");
  const orientation = flipped ? opposite(userColor) : userColor;
  const lastMove = useMemo(() => lastMoveSquares(moves), [moves]);
  const shapes = useMemo(
    () => hintShapes(hintStep, bestMove, fen),
    [hintStep, bestMove, fen],
  );
  const check = useMemo(() => parsePosition(fen).isCheck(), [fen]);
  // A new game starts without the drawings of the previous one.
  const drawingScope = game ? `game-${game.startedAt}` : "setup";
  const outcome = status === "over" ? positionOutcome(fen) : null;
  const score = evaluation?.score;

  // Clocks at their initial time before the game (decision J3).
  const shownClock = useMemo<ClockState | null>(() => {
    if (game) {
      return clock;
    }
    const control = timeControlOf(setup.timeControl);
    return control && newClock(control);
  }, [game, clock, setup.timeControl]);

  const strip = (color: Color) => (
    <PlayerStrip
      name={
        color === userColor
          ? (game?.userName ?? userName)
          : botPlayerName(game?.tier ?? setup.tier)
      }
      clock={
        shownClock ? <Clock clock={shownClock} color={color} /> : undefined
      }
    />
  );

  return (
    <div className={styles.page}>
      <div className={styles.boardColumn}>
        {status !== "loading" && (
          <BoardArea
            top={strip(opposite(orientation))}
            bottom={strip(orientation)}
            evalBar={
              <EvalBar
                score={score ?? EVEN_SCORE}
                orientation={orientation}
                outcome={outcome}
                hidden={!evalVisible || (score === undefined && !outcome)}
              />
            }
          >
            <Board
              fen={fen}
              orientation={orientation}
              lastMove={lastMove}
              check={check}
              movable={
                status === "playing" && sideToMove(fen) === userColor
                  ? userColor
                  : null
              }
              shapes={shapes}
              drawingScope={drawingScope}
              onMove={move}
            />
          </BoardArea>
        )}
      </div>
      <aside className={styles.panel}>
        {status === "setup" && <SetupPanel />}
        {(status === "playing" ||
          status === "over" ||
          status === "aborted") && (
          <GamePanel onResign={() => setConfirmResign(true)} />
        )}
      </aside>

      <Modal
        open={resultOpen && end !== null && game !== null}
        title={end && game ? resultTitle(end, game.userColor) : ""}
        onClose={closeResult}
        className={styles.modal}
      >
        {end && <p className={styles.text}>{causeText(end)}</p>}
        <ResultActions className={styles.actions} />
      </Modal>

      <Modal
        open={confirmResign && status === "playing"}
        title={labels.resignConfirm.title}
        onClose={() => setConfirmResign(false)}
        hideClose
        className={styles.modal}
      >
        <div className={styles.actions}>
          <Button
            onClick={() => {
              setConfirmResign(false);
              resign();
            }}
          >
            {labels.resignConfirm.confirm}
          </Button>
          <Button variant="secondary" onClick={() => setConfirmResign(false)}>
            {labels.resignConfirm.cancel}
          </Button>
        </div>
      </Modal>

      <Modal
        open={leave.blocked}
        title={labels.leaveConfirm.title}
        onClose={leave.stay}
        hideClose
        className={styles.modal}
      >
        <p className={styles.text}>{labels.leaveConfirm.text}</p>
        <div className={styles.actions}>
          <Button onClick={leave.proceed}>{labels.leaveConfirm.confirm}</Button>
          <Button variant="secondary" onClick={leave.stay}>
            {labels.leaveConfirm.cancel}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
