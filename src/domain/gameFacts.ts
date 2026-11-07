// Facts of a whole game for the coach summary, docs/COACH.md decisions C4
// and C27 to C29. As for a move, the coach only rephrases these facts.
// Keys are in English, values in French (decision C15).
import type { Color } from "chessops";
import { fr } from "../i18n/fr.ts";
import { moveNumber } from "../i18n/notation.ts";
import type { ClassifiedMove, GameClassification } from "./classify.ts";
import type { MoveFacts, Side } from "./facts.ts";
import { lookupOpening } from "./openings.ts";
import { parsePosition } from "./position.ts";
import { CLASSIFICATIONS, type Classification } from "./types.ts";

const labels = fr.coach.facts;

/** Key moments of a game, at most (decision C27). */
export const KEY_MOMENTS_MAX = 3;

/** Categories a key moment is chosen among (decision C27). */
const KEY_MOMENT_CLASSIFICATIONS: ReadonlySet<Classification> = new Set([
  "inaccuracy",
  "mistake",
  "blunder",
  "miss",
]);

/** PGN result token: `*` means unknown or game in progress. */
export type GameResultToken = "1-0" | "0-1" | "1/2-1/2" | "*";

export type ResultFact = (typeof labels.results)[keyof typeof labels.results];

/** A key moment: the facts of the move that matter in a summary. */
export interface KeyMomentFact {
  /** `23.` for a White move, `23…` for a Black move. */
  number: string;
  side: Side;
  played: MoveFacts["played"];
  /** Best move of the position before the move. */
  best: string;
  /** Win% of the player before and after the move, rounded. */
  winBefore: number;
  winAfter: number;
  winLoss: number;
  allowed: MoveFacts["allowed"];
  missed: MoveFacts["missed"];
  hanging: MoveFacts["hanging"];
  threatIgnored?: MoveFacts["threatIgnored"];
}

export interface GameFacts {
  /** Side of the user, absent when unknown. */
  userSide?: Side;
  /** Absent when the result is unknown. */
  result?: ResultFact;
  /** Opening of the report (decision R5), absent outside the book. */
  opening?: string;
  /** Game accuracy by side, one decimal; a side without any is absent. */
  accuracy: Partial<Record<Side, number>>;
  /** Moves of each category by side, without the zeros. */
  counts: Record<Side, Record<string, number>>;
  /** In the order of the game. */
  keyMoments: KeyMomentFact[];
}

/**
 * Opening of the game report: the position after the last Book move, null
 * without any (docs/UI.md decision R5).
 */
export function gameOpening(moves: readonly ClassifiedMove[]): string | null {
  const lastBook = moves.findLast((move) => move.classification === "book");
  return lastBook ? (lookupOpening(lastBook.fenAfter)?.name ?? null) : null;
}

/**
 * Moves of the key moments (decision C27): the biggest win% losses among
 * the errors of the user, or of both sides when the user's color is
 * unknown, earliest first on a tie; in the order of the game.
 */
export function keyMomentMoves(
  moves: readonly ClassifiedMove[],
  userColor: Color | null,
): ClassifiedMove[] {
  return moves
    .filter(
      (move) =>
        (userColor === null || move.color === userColor) &&
        KEY_MOMENT_CLASSIFICATIONS.has(move.classification),
    )
    .sort((a, b) => b.loss - a.loss || a.index - b.index)
    .slice(0, KEY_MOMENTS_MAX)
    .sort((a, b) => a.index - b.index);
}

/** The facts of a key moment, from the facts of its move. */
export function keyMomentFact(
  move: ClassifiedMove,
  facts: MoveFacts,
): KeyMomentFact {
  const moment: KeyMomentFact = {
    number: moveNumber(parsePosition(move.fenBefore).fullmoves, move.color),
    side: facts.side,
    played: facts.played,
    best: facts.best.san,
    winBefore: facts.evalBefore.winPercent,
    winAfter: facts.evalAfter.winPercent,
    winLoss: facts.winLoss,
    allowed: facts.allowed,
    missed: facts.missed,
    hanging: facts.hanging,
  };
  if (facts.threatIgnored) {
    moment.threatIgnored = facts.threatIgnored;
  }
  return moment;
}

function resultFact(result: GameResultToken): ResultFact | undefined {
  switch (result) {
    case "1-0":
      return labels.results.white;
    case "0-1":
      return labels.results.black;
    case "1/2-1/2":
      return labels.results.draw;
    case "*":
      return undefined;
  }
}

const roundAccuracy = (accuracy: number): number =>
  Math.round(accuracy * 10) / 10;

export interface GameFactsInput {
  analysis: GameClassification;
  userColor: Color | null;
  result: GameResultToken;
  /** Facts of the key moments, in the order of the game. */
  keyMoments: readonly KeyMomentFact[];
}

/** Facts of a game, docs/COACH.md decision C29. */
export function buildGameFacts({
  analysis,
  userColor,
  result,
  keyMoments,
}: GameFactsInput): GameFacts {
  const resultText = resultFact(result);
  const opening = gameOpening(analysis.moves);
  // Keys in the order of the summary: context first, key moments last.
  const facts: GameFacts = {
    ...(userColor === null ? {} : { userSide: labels.sides[userColor] }),
    ...(resultText === undefined ? {} : { result: resultText }),
    ...(opening === null ? {} : { opening }),
    accuracy: {},
    counts: { blancs: {}, noirs: {} },
    keyMoments: [...keyMoments],
  };
  for (const color of ["white", "black"] as const) {
    const side = labels.sides[color];
    const player = analysis.players[color];
    if (player.accuracy !== null) {
      facts.accuracy[side] = roundAccuracy(player.accuracy);
    }
    for (const classification of CLASSIFICATIONS) {
      const count = player.counts[classification];
      if (count > 0) {
        facts.counts[side][fr.classifications[classification]] = count;
      }
    }
  }
  return facts;
}
