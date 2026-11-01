// Menace ignorée, docs/COACH.md §2 and decisions C9, C10, pure part. A
// "null move" gives the turn to the opponent in P0; the engine (depth 10)
// then shows what the opponent threatens. The searches are run by the
// coach service.
import type { Color } from "chessops";
import { opposite } from "chessops";
import { makeFen } from "chessops/fen";
import { materialBalanceAlongLine } from "../material.ts";
import { parseLegalUci, parsePosition } from "../position.ts";
import type { Score } from "../types.ts";
import { IMMINENT_MATE_MAX_MOVES } from "./mate.ts";

export const THREAT_RULES = {
  /** Engine depth of the threat searches. */
  depth: 10,
  /** Material won, in pawns, from which a line is a threat. */
  minGain: 2,
  /** Half-moves of the line over which the material is counted (rule A7). */
  plies: 4,
  /** Longest mate that is a threat, in moves. */
  maxMateMoves: IMMINENT_MATE_MAX_MOVES,
} as const;

/**
 * P0 with the turn given to the opponent (no en passant square), null when
 * the side to move is in check: it cannot pass.
 */
export function nullMoveFen(fen: string): string | null {
  const pos = parsePosition(fen);
  if (pos.isCheck()) {
    return null;
  }
  const setup = pos.toSetup();
  const turn = opposite(setup.turn);
  return makeFen({
    ...setup,
    turn,
    epSquare: undefined,
    fullmoves: turn === "white" ? setup.fullmoves + 1 : setup.fullmoves,
  });
}

/** Moves to mate announced for `side` by a score, null if none. */
export function mateFor(score: Score, side: Color): number | null {
  if (score.kind !== "mate") {
    return null;
  }
  const winner: Color = score.value > 0 ? "white" : "black";
  return winner === side ? Math.abs(score.value) : null;
}

/**
 * Material won by `side` over the first 4 half-moves of a line (UCI) from
 * `fen`, or over the whole line if it is shorter.
 */
export function lineMaterialGain(
  fen: string,
  pv: readonly string[],
  side: Color,
): number {
  const balances = materialBalanceAlongLine(
    fen,
    pv.slice(0, THREAT_RULES.plies),
    side,
  );
  return balances.at(-1)! - balances[0]!;
}

/** What a threat brings: material won, and the mate when there is one. */
export interface ThreatOutcome {
  /** Material won by the threatening side over the line, in pawns. */
  gain: number;
  /** Moves to mate, null without mate. */
  mateIn: number | null;
}

/**
 * Outcome of a line of `side` from `fen` when it is a threat: a mate in at
 * most 5 moves (`mateIn`, from the engine), or at least 2 points of
 * material won over 4 half-moves. Null otherwise.
 */
export function threatOutcome(
  fen: string,
  pv: readonly string[],
  mateIn: number | null,
  side: Color,
): ThreatOutcome | null {
  const gain = lineMaterialGain(fen, pv, side);
  if (mateIn !== null && mateIn <= THREAT_RULES.maxMateMoves) {
    return { gain, mateIn };
  }
  return gain >= THREAT_RULES.minGain ? { gain, mateIn: null } : null;
}

/**
 * Position after the threatening move `uci` played in P1, the position
 * after the move of the player; null when the move is no longer legal.
 */
export function playThreat(fenAfter: string, uci: string): string | null {
  const pos = parsePosition(fenAfter);
  try {
    pos.play(parseLegalUci(pos, uci));
  } catch {
    return null;
  }
  return makeFen(pos.toSetup());
}
