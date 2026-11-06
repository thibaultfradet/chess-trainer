// Tactical motifs, docs/COACH.md §2. Every detector is a pure function of a
// chessops position; the motifs are typed objects naming the pieces and
// squares involved.
import type { Board, Color, Role, Square, SquareName } from "chessops";
import { makeSquare } from "chessops";
import { PIECE_VALUES } from "../material.ts";

/** A piece on the board. */
export interface PieceRef {
  color: Color;
  role: Role;
  square: SquareName;
}

/** Pièce en prise: attacked, and the exchange on its square loses (SEE < 0). */
export interface HangingMotif {
  type: "hanging";
  piece: PieceRef;
  /** Material the attacking side wins on the square, in pawns (> 0). */
  loss: number;
}

/** Pièce non défendue (pawns and kings excluded). */
export interface UndefendedMotif {
  type: "undefended";
  piece: PieceRef;
}

/** Fourchette: one piece attacks at least 2 profitable targets. */
export interface ForkMotif {
  type: "fork";
  attacker: PieceRef;
  targets: PieceRef[];
}

/**
 * Clouage: a slider aims, through a single enemy piece, at the king
 * (absolute) or at a piece worth more than the pinned one (relative).
 */
export interface PinMotif {
  type: "pin";
  kind: "absolute" | "relative";
  pinner: PieceRef;
  pinned: PieceRef;
  target: PieceRef;
}

/**
 * Enfilade: a slider attacks a piece worth more than the enemy piece behind
 * it on the same line, or a king in check.
 */
export interface SkewerMotif {
  type: "skewer";
  attacker: PieceRef;
  front: PieceRef;
  back: PieceRef;
}

/**
 * Attaque à la découverte: the moved piece unmasked a line of an allied
 * slider that now hits a profitable target. Échec à la découverte when the
 * target is the king.
 */
export interface DiscoveredAttackMotif {
  type: "discoveredAttack";
  check: boolean;
  /** The moved piece, on its destination square. */
  moved: PieceRef;
  attacker: PieceRef;
  target: PieceRef;
}

/** Échec double: two pieces give check. */
export interface DoubleCheckMotif {
  type: "doubleCheck";
  king: PieceRef;
  checkers: PieceRef[];
}

/**
 * Mat imminent: the engine announces a mate in N ≤ 5 moves. Mat du couloir
 * when the mated king is on the first or eighth rank, without escape square
 * because of its own pawns.
 */
export interface ImminentMateMotif {
  type: "imminentMate";
  /** Side that mates. */
  winner: Color;
  /** Moves to mate, as announced by the engine (≥ 1). */
  moves: number;
  backRank: boolean;
}

/** Surcharge: a defender alone protects at least 2 attacked pieces. */
export interface OverloadMotif {
  type: "overload";
  defender: PieceRef;
  defended: PieceRef[];
}

/**
 * Menace de promotion: pawn on its seventh rank with its promotion square
 * free, or a capture onto the last rank.
 */
export interface PromotionThreatMotif {
  type: "promotionThreat";
  pawn: PieceRef;
  /** Squares the pawn can promote on. */
  squares: SquareName[];
}

export type Motif =
  | HangingMotif
  | UndefendedMotif
  | ForkMotif
  | PinMotif
  | SkewerMotif
  | DiscoveredAttackMotif
  | DoubleCheckMotif
  | ImminentMateMotif
  | OverloadMotif
  | PromotionThreatMotif;

export type MotifType = Motif["type"];

/** The piece on `square`. Throws on an empty square. */
export function pieceAt(board: Board, square: Square): PieceRef {
  const piece = board.get(square);
  if (!piece) {
    throw new Error(`No piece on ${makeSquare(square)}`);
  }
  return { color: piece.color, role: piece.role, square: makeSquare(square) };
}

/** Value of a piece as a target or an attacker: the king is worth the most. */
export function tacticalValue(role: Role): number {
  return role === "king" ? Infinity : PIECE_VALUES[role];
}
