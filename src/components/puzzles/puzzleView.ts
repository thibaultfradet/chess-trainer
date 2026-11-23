// Pure display helpers of the puzzles page (docs/PUZZLES.md §4).
import type { Color, SquareName } from "chessops";
import { makeSan } from "chessops/san";
import { moveSquares, type HintStep } from "../../domain/play/hint.ts";
import { parseLegalUci, parsePosition } from "../../domain/position.ts";
import {
  PUZZLE_THEME_GROUPS,
  type PuzzleTheme,
  type PuzzleThemeGroup,
} from "../../domain/puzzles/themes.ts";
import { fr } from "../../i18n/fr.ts";
import { frenchSan } from "../../i18n/notation.ts";
import type {
  AnalysisEvaluation,
  PuzzlePhase,
} from "../../stores/puzzleStore.ts";
import type { BoardShape } from "../board/Board.tsx";
import { formatEvalLabel } from "../board/evalBar.ts";

const labels = fr.pages.puzzles;

/**
 * Hint of the puzzle, in two steps as on the play page (docs/BOT.md §3):
 * the square of the piece to move, then the arrow of the move.
 */
export function puzzleHintShapes(
  step: HintStep,
  expected: string | null,
): BoardShape[] {
  if (step === 0 || expected === null) {
    return [];
  }
  const { from, to } = moveSquares(expected);
  return step === 1
    ? [{ kind: "highlight", square: from, brush: "hint" }]
    : [{ kind: "arrow", from, to, brush: "hint" }];
}

/** Green arrow of the engine's best move, once known for this position. */
export function bestMoveShapes(
  evaluation: AnalysisEvaluation | null,
  fen: string,
): BoardShape[] {
  if (
    evaluation === null ||
    evaluation.fen !== fen ||
    evaluation.bestMove === null
  ) {
    return [];
  }
  const { from, to } = moveSquares(evaluation.bestMove);
  return [{ kind: "arrow", from, to, brush: "best" }];
}

/** Squares of a UCI move, for the last move highlight. */
export function moveHighlight(
  uci: string | undefined,
): readonly [SquareName, SquareName] | undefined {
  if (uci === undefined) {
    return undefined;
  }
  const { from, to } = moveSquares(uci);
  return [from, to];
}

/** Message of the puzzle in progress, null when there is none to show. */
export function statusText(
  phase: PuzzlePhase,
  ply: number,
  solver: Color,
): string | null {
  switch (phase) {
    case "wrong":
      return labels.wrongMove;
    case "showing":
      return labels.showingSolution;
    case "opponent":
    case "solving":
      // From the second move on, the user has found at least one.
      return ply >= 2 ? labels.goodMove : labels.findMove(solver === "white");
    default:
      return null;
  }
}

/** French SAN of a legal UCI move: `Cf3`, `Dxe7+`. */
export function frenchMove(fen: string, uci: string): string {
  const pos = parsePosition(fen);
  return frenchSan(makeSan(pos, parseLegalUci(pos, uci)));
}

/** « Meilleur coup : Cf3 (+1.3) », null while the engine has nothing. */
export function bestMoveText(
  evaluation: AnalysisEvaluation | null,
  fen: string,
): string | null {
  if (
    evaluation === null ||
    evaluation.fen !== fen ||
    evaluation.bestMove === null
  ) {
    return null;
  }
  return labels.analysis.bestMove(
    frenchMove(fen, evaluation.bestMove),
    formatEvalLabel(evaluation.score),
  );
}

export interface ThemeOptionGroup {
  group: PuzzleThemeGroup;
  label: string;
  themes: { value: PuzzleTheme; label: string }[];
}

/** Groups and themes of the theme picker (decision PB7). */
export function themeOptionGroups(): ThemeOptionGroup[] {
  return (Object.keys(PUZZLE_THEME_GROUPS) as PuzzleThemeGroup[]).map(
    (group) => ({
      group,
      label: labels.themeGroups[group],
      themes: PUZZLE_THEME_GROUPS[group].map((theme) => ({
        value: theme,
        label: labels.themes[theme],
      })),
    }),
  );
}

/** Checkmate or stalemate: the engine has no move to give. */
export function isGameOver(fen: string): boolean {
  const pos = parsePosition(fen);
  return pos.isCheckmate() || pos.isStalemate();
}

/** « 1 523 »: ratings with a narrow no-break space, as in French. */
export function formatRating(rating: number): string {
  return Math.round(rating).toLocaleString("fr-FR");
}

/** « 67 % ». */
export function formatRate(rate: number): string {
  return `${Math.round(rate * 100)} %`;
}
