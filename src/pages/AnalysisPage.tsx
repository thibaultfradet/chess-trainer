import { opposite, type Color, type SquareName } from "chessops";
import { INITIAL_FEN, makeFen } from "chessops/fen";
import { useState } from "react";
import {
  Board,
  type BoardBadge,
  type BoardShape,
} from "../components/board/Board.tsx";
import { BoardArea } from "../components/board/BoardArea.tsx";
import { EvalBar } from "../components/board/EvalBar.tsx";
import { PlayerStrip } from "../components/board/PlayerStrip.tsx";
import { parsePosition, playUci } from "../domain/position.ts";
import type { Score } from "../domain/types.ts";
import styles from "./AnalysisPage.module.css";

// Demo game hard-coded until the analysis report lands (ticket 2.3):
// 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6?? (3...g6 was best), White mates in one.
const DEMO_MOVES = ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"];
const DEMO_PLAYERS = {
  white: { name: "Alice", elo: 1520 },
  black: { name: "Bruno", elo: 1480 },
};
const DEMO_SCORE: Score = { kind: "mate", value: 1 };
const DEMO_SHAPES: readonly BoardShape[] = [
  { kind: "arrow", from: "g7", to: "g6", brush: "best" },
];
const DEMO_BADGES: readonly BoardBadge[] = [
  { square: "f6", classification: "blunder" },
];
const NO_SHAPES: readonly BoardShape[] = [];
const NO_BADGES: readonly BoardBadge[] = [];

interface DemoState {
  fen: string;
  lastMove: readonly [SquareName, SquareName];
  check: boolean;
  annotated: boolean;
}

function squaresOf(uci: string): [SquareName, SquareName] {
  return [uci.slice(0, 2) as SquareName, uci.slice(2, 4) as SquareName];
}

function play(fen: string, uci: string): Omit<DemoState, "annotated"> {
  const pos = parsePosition(fen);
  playUci(pos, uci);
  return {
    fen: makeFen(pos.toSetup()),
    lastMove: squaresOf(uci),
    check: pos.isCheck(),
  };
}

function initialDemoState(): DemoState {
  const pos = parsePosition(INITIAL_FEN);
  for (const uci of DEMO_MOVES) {
    playUci(pos, uci);
  }
  return {
    fen: makeFen(pos.toSetup()),
    lastMove: squaresOf(DEMO_MOVES[DEMO_MOVES.length - 1] ?? ""),
    check: pos.isCheck(),
    annotated: true,
  };
}

export function AnalysisPage() {
  const [demo, setDemo] = useState(initialDemoState);
  const turn = parsePosition(demo.fen).turn;
  const orientation: Color = "white";

  const handleMove = (uci: string) => {
    setDemo((current) => ({ ...play(current.fen, uci), annotated: false }));
  };

  return (
    <div className={styles.page}>
      <div className={styles.boardColumn}>
        <BoardArea
          top={<PlayerStrip {...DEMO_PLAYERS[opposite(orientation)]} />}
          bottom={<PlayerStrip {...DEMO_PLAYERS[orientation]} />}
          evalBar={<EvalBar score={DEMO_SCORE} orientation={orientation} />}
        >
          <Board
            fen={demo.fen}
            orientation={orientation}
            lastMove={demo.lastMove}
            check={demo.check}
            movable={turn}
            shapes={demo.annotated ? DEMO_SHAPES : NO_SHAPES}
            badges={demo.annotated ? DEMO_BADGES : NO_BADGES}
            onMove={handleMove}
          />
        </BoardArea>
      </div>
      <aside className={styles.panel} />
    </div>
  );
}
