// Tactical motifs of a move, docs/COACH.md §2: the motifs the move creates
// for the side that plays it. The coach looks for them on the opponent's
// best reply to the move played (what the move allowed) and on the best
// move of the engine (what was missed).
import type { Color, NormalMove, Position, SquareName } from "chessops";
import { opposite } from "chessops";
import { findDiscoveredAttacks } from "./discovered.ts";
import { findDoubleCheck } from "./doubleCheck.ts";
import { findForks } from "./fork.ts";
import { findHangingPieces } from "./hanging.ts";
import { findOverloads } from "./overload.ts";
import { findPins } from "./pin.ts";
import { findPromotionThreats } from "./promotion.ts";
import { findSkewers } from "./skewer.ts";
import type { Motif, MotifType } from "./types.ts";
import { findUndefendedPieces } from "./undefended.ts";

export { hangingLoss, findHangingPieces } from "./hanging.ts";
export { findUndefendedPieces } from "./undefended.ts";
export { findForks, isProfitableTarget } from "./fork.ts";
export { findPins } from "./pin.ts";
export { findSkewers } from "./skewer.ts";
export { findDiscoveredAttacks } from "./discovered.ts";
export { findDoubleCheck } from "./doubleCheck.ts";
export {
  findImminentMate,
  IMMINENT_MATE_MAX_MOVES,
  isBackRankMate,
} from "./mate.ts";
export { findOverloads } from "./overload.ts";
export { findPromotionThreats } from "./promotion.ts";
export type * from "./types.ts";

/** Order of the motifs, as in the table of docs/COACH.md §2. */
export const MOTIF_ORDER: readonly MotifType[] = [
  "hanging",
  "undefended",
  "fork",
  "pin",
  "skewer",
  "discoveredAttack",
  "doubleCheck",
  "imminentMate",
  "overload",
  "promotionThreat",
];

/**
 * Motifs of `side` standing in a position, read from the board alone:
 * enemy pieces en prise, forks, pins, skewers, overloaded enemy defenders
 * and promotion threats.
 */
export function findBoardMotifs(pos: Position, side: Color): Motif[] {
  const board = pos.board;
  return [
    ...findHangingPieces(board, opposite(side)),
    ...findForks(board, side),
    ...findPins(board, side),
    ...findSkewers(board, side),
    ...findOverloads(board, side),
    ...findPromotionThreats(board, side),
  ];
}

/** Identity of a motif: its type and the pieces involved. */
function motifKey(motif: Motif): string {
  return JSON.stringify(motif, (key, value: unknown) =>
    key === "loss" ? undefined : value,
  );
}

/** Squares of the enemy pieces a motif aims at. */
function targetSquares(motif: Motif): SquareName[] {
  switch (motif.type) {
    case "hanging":
      return [motif.piece.square];
    case "fork":
      return motif.targets.map((piece) => piece.square);
    case "pin":
      return [motif.pinned.square, motif.target.square];
    case "skewer":
      return [motif.front.square, motif.back.square];
    case "discoveredAttack":
      return [motif.target.square];
    case "overload":
      return motif.defended.map((piece) => piece.square);
    case "promotionThreat":
      return motif.squares;
    case "undefended":
    case "doubleCheck":
    case "imminentMate":
      return [];
  }
}

/**
 * Motifs a legal move creates for the side that plays it: board motifs
 * that did not stand before the move, discovered attacks and double check.
 * An undefended enemy piece is reported only when it is the target of one
 * of them. Announced mates come from the engine (`findImminentMate`).
 */
export function findMoveMotifs(before: Position, move: NormalMove): Motif[] {
  const side = before.turn;
  const after = before.clone();
  after.play(move);
  const standing = new Set(findBoardMotifs(before, side).map(motifKey));
  const created: Motif[] = [
    ...findBoardMotifs(after, side).filter(
      (motif) => !standing.has(motifKey(motif)),
    ),
    ...findDiscoveredAttacks(before, move),
  ];
  const doubleCheck = findDoubleCheck(after);
  if (doubleCheck) {
    created.push(doubleCheck);
  }
  const targets = new Set(created.flatMap(targetSquares));
  const undefended = findUndefendedPieces(after.board, opposite(side)).filter(
    (motif) => targets.has(motif.piece.square),
  );
  return [...created, ...undefended].sort(
    (a, b) => MOTIF_ORDER.indexOf(a.type) - MOTIF_ORDER.indexOf(b.type),
  );
}
