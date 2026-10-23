// Move classification, docs/ANALYSIS.md §3 to §6.
import type {
  Board,
  ByColor,
  Color,
  NormalMove,
  Piece,
  Position,
  Square,
} from "chessops";
import { isNormal, opposite, parseUci, squareRank } from "chessops";
import { normalizeMove } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { gameAccuracy, moveAccuracy } from "./accuracy.ts";
import {
  materialBalance,
  materialBalanceAlongLine,
  PIECE_VALUES,
} from "./material.ts";
import { isBookPosition } from "./openings.ts";
import { parseLegalUci, parsePosition, positionEpd } from "./position.ts";
import { seeCapture, seeMove } from "./see.ts";
import type { Classification, EngineLine, PositionEval } from "./types.ts";
import { CLASSIFICATIONS } from "./types.ts";
import { povWinPercent, whiteWinPercent, winPercentFor } from "./winPercent.ts";

/**
 * Version of the classification algorithm. Bump it whenever a rule or a
 * constant changes: stored classifications are then recomputed.
 */
export const ALGO_VERSION = 1;

/** Maximum loss (win% points) of each category, §3. Above: Blunder. */
export const LOSS_THRESHOLDS = {
  best: 0.5,
  veryGood: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 20,
} as const;

/** Brilliant move conditions, §4. */
export const BRILLIANT_RULES = {
  /** 1. Good move: loss ≤ 2. */
  maxLoss: 2,
  /** 2. Real sacrifice: SEE ≤ −2 (pawns). */
  maxSee: -2,
  /** 3. Sacrifice kept: material at least 2 points below the balance before the move… */
  minMaterialDeficit: 2,
  /** …after this many half-moves of the principal variation. */
  pvPlies: 4,
  /** 4. Sound position: winAfter ≥ 50. */
  minWinAfter: 50,
  /** 5. Not already crushing: winBefore < 95. */
  maxWinBefore: 95,
} as const;

/** Excellent (only good move) conditions, §5. */
export const EXCELLENT_RULES = {
  /** 2. win%(PV1) − win%(PV2) ≥ 20. */
  minGap: 20,
  /** 3. win%(PV2) < 90, kept as a safeguard although implied by 2 (A10). */
  maxSecondWin: 90,
} as const;

/** Miss conditions, §6. */
export const MISS_RULES = {
  /** 2. winBefore ≥ 60. */
  minWinBefore: 60,
  /** 3. winAfter ≥ win% before the opponent's error − 5. */
  tolerance: 5,
} as const;

/** The opponent's previous move, as needed by the rules. */
export interface PreviousMove {
  /** FEN before the opponent's move. */
  fenBefore: string;
  /** The opponent's move, UCI. */
  uci: string;
  classification: Classification;
  /** The opponent's win% before that move, from the opponent's point of view. */
  winBefore: number;
}

export interface MoveContext {
  /** FEN of P0, the position before the move. */
  fenBefore: string;
  /** Move played, UCI. */
  uci: string;
  /** Evaluation of P0, MultiPV 2. */
  evalBefore: PositionEval;
  /**
   * Best line of P1, the position after the move, with its PV. Unused, and
   * may be null, when P1 is checkmate or stalemate.
   */
  bestLineAfter: EngineLine | null;
  /** Number of legal moves in P0. */
  legalMoveCount: number;
  /** P1 is in the opening book. */
  inBook: boolean;
  /** Every previous move of the game was classified Book. */
  bookPrefix: boolean;
  /** The opponent's previous move, null for the first move of the game. */
  previousMove: PreviousMove | null;
}

export interface MoveClassification {
  classification: Classification;
  /** Mover's win% in P0, from the best engine line. */
  winBefore: number;
  /** Mover's win% in P1. */
  winAfter: number;
  /** max(0, winBefore − winAfter). */
  loss: number;
}

/** Number of legal moves; a promotion counts once per promotion piece. */
export function countLegalMoves(pos: Position): number {
  let count = 0;
  for (const [from, dests] of pos.allDests()) {
    const promotes =
      pos.board.pawn.has(from) &&
      [...dests].some((to) => squareRank(to) === 0 || squareRank(to) === 7);
    count += dests.size() * (promotes ? 4 : 1);
  }
  return count;
}

/**
 * White's win% in a position: from the rules when the game is over
 * (checkmate: 0 or 100, stalemate: 50), otherwise from the best line.
 */
export function positionWhiteWinPercent(
  pos: Position,
  bestLine: EngineLine | null | undefined,
): number {
  if (pos.isCheckmate()) {
    return pos.turn === "white" ? 0 : 100;
  }
  if (pos.isStalemate()) {
    return 50;
  }
  if (!bestLine) {
    throw new Error(`Missing engine line for ${makeFen(pos.toSetup())}`);
  }
  return whiteWinPercent(bestLine.score);
}

/** Opponent's piece taken by `move`, en passant included. */
function capturedPiece(pos: Position, move: NormalMove): Piece | undefined {
  const mover = pos.board.get(move.from);
  const target = pos.board.get(move.to);
  if (target && target.color !== mover?.color) {
    return target;
  }
  if (mover?.role === "pawn" && move.to === pos.epSquare) {
    return { role: "pawn", color: opposite(mover.color) };
  }
  return undefined;
}

/**
 * The move takes back, on the square where the opponent has just captured,
 * a piece of the same value as the one the opponent took (§4.6, §5.4,
 * decision A6).
 */
export function isSameValueRecapture(
  pos: Position,
  move: NormalMove,
  previousMove: PreviousMove | null,
): boolean {
  if (!previousMove) {
    return false;
  }
  const previousPos = parsePosition(previousMove.fenBefore);
  const opponentMove = parseLegalUci(previousPos, previousMove.uci);
  const lost = capturedPiece(previousPos, opponentMove);
  const taken = capturedPiece(pos, move);
  return (
    lost !== undefined &&
    taken !== undefined &&
    move.to === opponentMove.to &&
    PIECE_VALUES[taken.role] === PIECE_VALUES[lost.role]
  );
}

/** SEE of the piece of `owner` on `square`: what it stands to lose (≤ 0). */
const pieceSee = (board: Board, square: Square, owner: Color): number =>
  -seeCapture(board, square, opposite(owner));

/**
 * §4.2 Real sacrifice: the moved piece lands where the exchange loses
 * (SEE ≤ −2), or another piece of the player is left en prise (SEE ≤ −2 on
 * its square) while it was not before the move.
 */
export function isSacrifice(
  before: Position,
  move: NormalMove,
  after: Position,
): boolean {
  const { maxSee } = BRILLIANT_RULES;
  if (seeMove(before, move) <= maxSee) {
    return true;
  }
  const player = before.turn;
  for (const square of after.board[player].diff(after.board.king)) {
    const previous = before.board.get(square);
    const unmoved =
      square !== move.to &&
      previous?.color === player &&
      previous.role === after.board.getRole(square);
    if (
      unmoved &&
      pieceSee(after.board, square, player) <= maxSee &&
      pieceSee(before.board, square, player) > maxSee
    ) {
      return true;
    }
  }
  return false;
}

/**
 * §4.3 Sacrifice kept: after the first 4 half-moves of the principal
 * variation of P1 (fewer if it ends sooner), the player's material balance
 * is still at least 2 points below its balance in P0 (decision A7).
 */
export function isSacrificeKept(
  before: Position,
  after: Position,
  bestLineAfter: EngineLine | null,
): boolean {
  const player = before.turn;
  const pv = bestLineAfter?.pv.slice(0, BRILLIANT_RULES.pvPlies) ?? [];
  const balances = materialBalanceAlongLine(
    makeFen(after.toSetup()),
    pv,
    player,
  );
  return (
    balances.at(-1)! <=
    materialBalance(before.board, player) - BRILLIANT_RULES.minMaterialDeficit
  );
}

/** Whether a UCI move of an engine line is the move played. */
function isSameMove(
  pos: Position,
  move: NormalMove,
  uci: string | undefined,
): boolean {
  const parsed = uci === undefined ? undefined : parseUci(uci);
  if (!parsed) {
    return false;
  }
  const other = normalizeMove(pos, parsed);
  return (
    isNormal(other) &&
    other.from === move.from &&
    other.to === move.to &&
    other.promotion === move.promotion
  );
}

/** Category from the loss alone, §3 rules 6 to 10. */
export function classifyByLoss(loss: number): Classification {
  if (loss <= LOSS_THRESHOLDS.veryGood) {
    return "veryGood";
  }
  if (loss <= LOSS_THRESHOLDS.good) {
    return "good";
  }
  if (loss <= LOSS_THRESHOLDS.inaccuracy) {
    return "inaccuracy";
  }
  if (loss <= LOSS_THRESHOLDS.mistake) {
    return "mistake";
  }
  return "blunder";
}

/** Classifies a move, docs/ANALYSIS.md §3: the first matching rule wins. */
export function classifyMove(ctx: MoveContext): MoveClassification {
  const before = parsePosition(ctx.fenBefore);
  const player = before.turn;
  const move = parseLegalUci(before, ctx.uci);
  const after = before.clone();
  after.play(move);

  const [firstLine, secondLine] = ctx.evalBefore.lines;
  if (!firstLine) {
    throw new Error(`Missing engine line for ${ctx.fenBefore}`);
  }
  const winBefore = winPercentFor(firstLine.score, player);
  const winAfter = povWinPercent(
    positionWhiteWinPercent(after, ctx.bestLineAfter),
    player,
  );
  const loss = Math.max(0, winBefore - winAfter);
  const result = (classification: Classification): MoveClassification => ({
    classification,
    winBefore,
    winAfter,
    loss,
  });

  // 0. Forced: a single legal move.
  if (ctx.legalMoveCount === 1) {
    return result("forced");
  }
  // 1. Book: P1 is in the book and every previous move was Book.
  if (ctx.inBook && ctx.bookPrefix) {
    return result("book");
  }
  const recapture = isSameValueRecapture(before, move, ctx.previousMove);
  // 2. Brilliant, §4.
  if (
    loss <= BRILLIANT_RULES.maxLoss &&
    isSacrifice(before, move, after) &&
    isSacrificeKept(before, after, ctx.bestLineAfter) &&
    winAfter >= BRILLIANT_RULES.minWinAfter &&
    winBefore < BRILLIANT_RULES.maxWinBefore &&
    !recapture
  ) {
    return result("brilliant");
  }
  const best =
    isSameMove(before, move, firstLine.pv[0]) || loss <= LOSS_THRESHOLDS.best;
  // 3. Excellent (only good move), §5.
  if (best && secondLine && !recapture) {
    const secondWin = winPercentFor(secondLine.score, player);
    if (
      winBefore - secondWin >= EXCELLENT_RULES.minGap &&
      secondWin < EXCELLENT_RULES.maxSecondWin
    ) {
      return result("excellent");
    }
  }
  // 4. Best move.
  if (best) {
    return result("best");
  }
  // 5. Miss, §6: replaces Mistake or Blunder. Only a previous Mistake or
  // Blunder counts, not a previous Miss (decision A11).
  const previous = ctx.previousMove;
  if (
    loss > LOSS_THRESHOLDS.inaccuracy &&
    previous &&
    (previous.classification === "mistake" ||
      previous.classification === "blunder")
  ) {
    // The player's win% before the opponent's error.
    const winBeforeError = 100 - previous.winBefore;
    if (
      winBefore >= MISS_RULES.minWinBefore &&
      winAfter >= winBeforeError - MISS_RULES.tolerance
    ) {
      return result("miss");
    }
  }
  // 6 to 10. Very good, Good, Inaccuracy, Mistake, Blunder.
  return result(classifyByLoss(loss));
}

export interface GameInput {
  /** FEN of the initial position. */
  initialFen: string;
  /** Moves of the game, UCI. */
  moves: readonly string[];
  /**
   * Evaluations (MultiPV 2) of the n + 1 positions of the game: `evals[i]`
   * is the position before move i, the last one the final position.
   */
  evals: readonly PositionEval[];
}

export interface ClassifiedMove extends MoveClassification {
  /** Index of the move in the game, from 0. */
  index: number;
  color: Color;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  /** Accuracy of the move, null for a Forced move (excluded). */
  accuracy: number | null;
}

export interface PlayerSummary {
  /** Game accuracy, null without any counted move. */
  accuracy: number | null;
  counts: Record<Classification, number>;
}

export interface GameClassification {
  algoVersion: number;
  moves: ClassifiedMove[];
  players: ByColor<PlayerSummary>;
}

const emptyCounts = (): Record<Classification, number> =>
  Object.fromEntries(CLASSIFICATIONS.map((c) => [c, 0])) as Record<
    Classification,
    number
  >;

/**
 * Classifies every move of a game, then computes the accuracy and the
 * counters of each player. Forced moves are excluded from the accuracy.
 */
export function classifyGame(
  { initialFen, moves, evals }: GameInput,
  isBook: (fen: string) => boolean = isBookPosition,
): GameClassification {
  if (evals.length !== moves.length + 1) {
    throw new Error(
      `Expected ${moves.length + 1} evaluations, got ${evals.length}`,
    );
  }
  const pos = parsePosition(initialFen);
  const startColor = pos.turn;
  const whiteWinPercents: number[] = [];
  const classified: ClassifiedMove[] = [];

  const checkEval = (index: number): PositionEval => {
    const positionEval = evals[index]!;
    if (positionEpd(parsePosition(positionEval.fen)) !== positionEpd(pos)) {
      throw new Error(`Evaluation ${index} does not match the position`);
    }
    return positionEval;
  };

  moves.forEach((uci, index) => {
    const evalBefore = checkEval(index);
    whiteWinPercents.push(positionWhiteWinPercent(pos, evalBefore.lines[0]));
    const fenBefore = makeFen(pos.toSetup());
    const color = pos.turn;
    const legalMoveCount = countLegalMoves(pos);
    pos.play(parseLegalUci(pos, uci));
    const fenAfter = makeFen(pos.toSetup());
    const previous = classified.at(-1);

    const result = classifyMove({
      fenBefore,
      uci,
      evalBefore,
      bestLineAfter: evals[index + 1]!.lines[0] ?? null,
      legalMoveCount,
      inBook: isBook(fenAfter),
      bookPrefix: classified.every((m) => m.classification === "book"),
      previousMove: previous
        ? {
            fenBefore: previous.fenBefore,
            uci: previous.uci,
            classification: previous.classification,
            winBefore: previous.winBefore,
          }
        : null,
    });
    classified.push({
      ...result,
      index,
      color,
      uci,
      fenBefore,
      fenAfter,
      accuracy:
        result.classification === "forced"
          ? null
          : moveAccuracy(result.winBefore, result.winAfter),
    });
  });
  whiteWinPercents.push(
    positionWhiteWinPercent(pos, checkEval(moves.length).lines[0]),
  );

  const accuracy = gameAccuracy({
    whiteWinPercents,
    startColor,
    excludedMoves: new Set(
      classified.filter((m) => m.accuracy === null).map((m) => m.index),
    ),
  });
  const players: ByColor<PlayerSummary> = {
    white: { accuracy: accuracy.white, counts: emptyCounts() },
    black: { accuracy: accuracy.black, counts: emptyCounts() },
  };
  for (const m of classified) {
    players[m.color].counts[m.classification] += 1;
  }
  return { algoVersion: ALGO_VERSION, moves: classified, players };
}
