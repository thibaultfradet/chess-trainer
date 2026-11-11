// Pure display helpers of the play page, docs/UI.md §6 and decisions J1 to
// J13.
import type { Color, SquareName } from "chessops";
import type { GameEnd } from "../../domain/play/gameEnd.ts";
import { moveSquares, type HintStep } from "../../domain/play/hint.ts";
import { tierElo, type BotTier } from "../../domain/play/tiers.ts";
import { fr } from "../../i18n/fr.ts";
import type { BestMove } from "../../stores/playStore.ts";
import type { BoardShape } from "../board/Board.tsx";

const labels = fr.pages.play;

/** `≈ 1600` or `Maximum`, in the list of tiers. */
export function tierOptionLabel(tier: BotTier): string {
  return tier === "maximum"
    ? labels.tiers.maximum
    : labels.tierOption(tierElo(tier));
}

/**
 * Shapes of the hint (docs/BOT.md §3 and decision B14): the start square
 * after the first click, the arrow alone after the second. Nothing until
 * the best move of the current position is known.
 */
export function hintShapes(
  step: HintStep,
  bestMove: BestMove | null,
  fen: string,
): BoardShape[] {
  if (step === 0 || bestMove === null || bestMove.fen !== fen) {
    return [];
  }
  const { from, to } = moveSquares(bestMove.uci);
  return step === 1
    ? [{ kind: "highlight", square: from, brush: "hint" }]
    : [{ kind: "arrow", from, to, brush: "hint" }];
}

/** Squares of the last move, for its highlight. */
export function lastMoveSquares(
  moves: readonly string[],
): readonly [SquareName, SquareName] | undefined {
  const last = moves.at(-1);
  if (last === undefined) {
    return undefined;
  }
  const { from, to } = moveSquares(last);
  return [from, to];
}

export type UserOutcome = "win" | "loss" | "draw";

export function userOutcome(end: GameEnd, userColor: Color): UserOutcome {
  if (end.winner === null) {
    return "draw";
  }
  return end.winner === userColor ? "win" : "loss";
}

/** « Victoire », « Défaite » or « Nulle ». */
export function resultTitle(end: GameEnd, userColor: Color): string {
  return labels.outcomes[userOutcome(end, userColor)];
}

/** « par mat », « au temps »… */
export function causeText(end: GameEnd): string {
  return labels.causes[end.cause];
}
