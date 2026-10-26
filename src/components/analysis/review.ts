// Pure data of the move review, docs/UI.md §4 and decisions R5, R9 to R16.
import type { Color, SquareName } from "chessops";
import { makeFen } from "chessops/fen";
import { makeSanAndPlay } from "chessops/san";
import type { ClassifiedMove } from "../../domain/classify.ts";
import { lookupOpening } from "../../domain/openings.ts";
import {
  parseLegalUci,
  parsePosition,
  playUci,
} from "../../domain/position.ts";
import type { Classification } from "../../domain/types.ts";
import { fr } from "../../i18n/fr.ts";
import { frenchSan, moveNumber } from "../../i18n/notation.ts";
import type { Preview, RetryState } from "../../stores/analysisStore.ts";

const labels = fr.pages.analysis.card;

/** A move of the game, as displayed. */
export interface GameMove {
  /** Position after the move. */
  ply: number;
  color: Color;
  /** Full move number. */
  fullmoves: number;
  /** French SAN. */
  san: string;
  uci: string;
}

/** The moves of a game in French SAN. */
export function gameMoves(
  initialFen: string,
  moves: readonly string[],
): GameMove[] {
  const pos = parsePosition(initialFen);
  return moves.map((uci, index) => {
    const color = pos.turn;
    const fullmoves = pos.fullmoves;
    const san = frenchSan(makeSanAndPlay(pos, parseLegalUci(pos, uci)));
    return { ply: index + 1, color, fullmoves, san, uci };
  });
}

/** A line of the move list: a number, the White move, the Black move. */
export interface MoveRow {
  fullmoves: number;
  /** Null when the game starts with a Black move. */
  white: GameMove | null;
  black: GameMove | null;
}

export function moveRows(moves: readonly GameMove[]): MoveRow[] {
  const rows: MoveRow[] = [];
  for (const move of moves) {
    const last = rows.at(-1);
    if (move.color === "white") {
      rows.push({ fullmoves: move.fullmoves, white: move, black: null });
    } else if (
      last &&
      last.black === null &&
      last.fullmoves === move.fullmoves
    ) {
      last.black = move;
    } else {
      rows.push({ fullmoves: move.fullmoves, white: null, black: move });
    }
  }
  return rows;
}

/** Half-moves of the principal variation shown in the move card. */
export const LINE_MAX_PLIES = 10;

/** A move of a principal variation, as displayed. */
export interface LineMove {
  /** Index of the move in the line. */
  index: number;
  /** `12.` before a White move, `12…` before a first Black move. */
  number: string | null;
  /** French SAN. */
  san: string;
  uci: string;
  fenAfter: string;
}

/**
 * The first `limit` moves of an engine line from `fen`, in French SAN.
 * The line stops at a move that is not legal.
 */
export function lineMoves(
  fen: string,
  pv: readonly string[],
  limit: number = LINE_MAX_PLIES,
): LineMove[] {
  const pos = parsePosition(fen);
  const line: LineMove[] = [];
  for (const [index, uci] of pv.slice(0, limit).entries()) {
    let move;
    try {
      move = parseLegalUci(pos, uci);
    } catch {
      break;
    }
    const color = pos.turn;
    const number =
      color === "white" || index === 0
        ? moveNumber(pos.fullmoves, color)
        : null;
    const san = frenchSan(makeSanAndPlay(pos, move));
    line.push({ index, number, san, uci, fenAfter: makeFen(pos.toSetup()) });
  }
  return line;
}

/** Opening of the position after a move, null outside the book. */
export function openingAfter(move: ClassifiedMove): string | null {
  return lookupOpening(move.fenAfter)?.name ?? null;
}

/**
 * Opening of the game report: the position after the last Book move, null
 * without any (decision R5).
 */
export function reportOpening(moves: readonly ClassifiedMove[]): string | null {
  const lastBook = moves.findLast((move) => move.classification === "book");
  return lastBook ? openingAfter(lastBook) : null;
}

/** "From the Inaccuracy on": retry buttons and template text (R9). */
const RETRY_CLASSIFICATIONS: ReadonlySet<Classification> = new Set([
  "inaccuracy",
  "mistake",
  "blunder",
  "miss",
]);

/** Whether a move gets the retry buttons and the best move text. */
export function isRetryable(classification: Classification): boolean {
  return RETRY_CLASSIFICATIONS.has(classification);
}

/** `Cf3 est une gaffe`, `e4 est un coup de théorie (Ruy Lopez)`. */
export function movePhrase(
  classification: Classification,
  san: string,
  opening: string | null,
): string {
  return classification === "book"
    ? labels.book(san, opening)
    : labels.phrases[classification](san);
}

/**
 * Template text of the move card, until the coach: the best move from the
 * Inaccuracy on, nothing otherwise.
 */
export function bestMoveText(
  classification: Classification,
  bestSan: string | undefined,
): string | null {
  return isRetryable(classification) && bestSan !== undefined
    ? labels.bestWas(bestSan)
    : null;
}

/** Categories without the best move arrow (decision R13). */
const WITHOUT_ARROW: ReadonlySet<Classification> = new Set([
  "brilliant",
  "excellent",
  "best",
  "forced",
  "book",
]);

export function showsBestArrow(classification: Classification): boolean {
  return !WITHOUT_ARROW.has(classification);
}

export function squaresOf(uci: string): [SquareName, SquareName] {
  return [uci.slice(0, 2) as SquareName, uci.slice(2, 4) as SquareName];
}

/** What the board shows. */
export interface BoardView {
  fen: string;
  lastMove?: [SquareName, SquareName];
  badge?: { square: SquareName; classification: Classification };
  /** Best move arrow. */
  arrow?: [SquareName, SquareName];
  /** Side allowed to move, null for a static board. */
  movable: Color | null;
}

export interface BoardViewInput {
  /** FENs of the n + 1 positions of the game. */
  positions: readonly string[];
  /** Moves of the game, UCI. */
  moves: readonly string[];
  /** Classified moves, null until the analysis is done. */
  classified: readonly ClassifiedMove[] | null;
  ply: number;
  preview: Preview | null;
  retry: RetryState | null;
  /** Best move (UCI) in the position before the current move. */
  bestUci: string | undefined;
  /** Principal variation of the current move. */
  line: readonly LineMove[];
}

/**
 * Board of the analysis page: the current move with its badge and best
 * move arrow, a preview (R11, R12) or the retry mode (R16).
 */
export function boardView(input: BoardViewInput): BoardView {
  const { positions, moves, classified, ply, preview, retry, bestUci } = input;
  const lastMoveBefore = (p: number) => {
    const uci = p > 0 ? moves[p - 1] : undefined;
    return uci === undefined ? undefined : squaresOf(uci);
  };
  const bestArrow = bestUci === undefined ? undefined : squaresOf(bestUci);

  if (retry) {
    const before = positions[retry.moveIndex]!;
    if (retry.attempt !== null) {
      const pos = parsePosition(before);
      playUci(pos, retry.attempt);
      return {
        fen: makeFen(pos.toSetup()),
        lastMove: squaresOf(retry.attempt),
        movable: null,
      };
    }
    return {
      fen: before,
      lastMove: lastMoveBefore(retry.moveIndex),
      arrow: retry.solution ? bestArrow : undefined,
      movable: parsePosition(before).turn,
    };
  }

  if (preview?.kind === "line") {
    const move = input.line[preview.index];
    if (move) {
      return {
        fen: move.fenAfter,
        lastMove: squaresOf(move.uci),
        movable: null,
      };
    }
  }
  if (preview?.kind === "best" && ply > 0) {
    return {
      fen: positions[ply - 1]!,
      lastMove: lastMoveBefore(ply - 1),
      arrow: bestArrow,
      movable: null,
    };
  }

  const view: BoardView = {
    fen: positions[ply]!,
    lastMove: lastMoveBefore(ply),
    movable: null,
  };
  const move = ply > 0 ? classified?.[ply - 1] : undefined;
  if (move) {
    view.badge = {
      square: squaresOf(move.uci)[1],
      classification: move.classification,
    };
    if (showsBestArrow(move.classification)) {
      view.arrow = bestArrow;
    }
  }
  return view;
}
