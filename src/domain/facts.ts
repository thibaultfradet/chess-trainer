// Facts of a move for the coach, docs/COACH.md §1 and decisions C12 to C17.
// The coach (LLM) only rephrases these facts: it never analyses the
// position. Keys are in English, values in French (decision C15), moves in
// French notation.
import type {
  Color,
  NormalMove,
  Piece,
  Position,
  Role,
  SquareName,
} from "chessops";
import { makeSquare, opposite } from "chessops";
import { makeFen } from "chessops/fen";
import { makeSanAndPlay } from "chessops/san";
import { fr } from "../i18n/fr.ts";
import { frenchSan } from "../i18n/notation.ts";
import type { ClassifiedMove } from "./classify.ts";
import { materialBalance } from "./material.ts";
import { lookupOpening } from "./openings.ts";
import { parseLegalUci, parsePosition } from "./position.ts";
import { isSameMove } from "./retry.ts";
import {
  findHangingPieces,
  findImminentMate,
  findMoveMotifs,
  type Motif,
  type PieceRef,
} from "./tactics/index.ts";
import type { ThreatOutcome } from "./tactics/threat.ts";
import type { EngineLine, PositionEval, Score } from "./types.ts";

/** Half-moves of the lines given to the coach. */
export const FACTS_PV_PLIES = 6;

const labels = fr.coach.facts;
type MotifLabels = typeof labels.motifs;

export type Side = (typeof labels.sides)[Color];
export type PieceName = (typeof labels.pieces)[Role];

export interface PieceFact {
  piece: PieceName;
  side: Side;
  square: SquareName;
}

/**
 * Evaluation from the player's point of view (decision C12): pawns with one
 * decimal, or moves to mate (positive when the player mates, 0 when the
 * position is checkmate), and the player's win%, rounded.
 */
export type EvalView =
  | { pawns: number; winPercent: number }
  | { mateIn: number; winPercent: number };

/** Material along a line (decision C14). */
export interface MaterialDelta {
  /** Player's balance at the end of the line minus its balance in P0. */
  afterPv: number;
  /** Pieces taken along the line: `fou e4 (noirs)`. */
  pieces: string[];
}

export type MotifFact =
  | { type: MotifLabels["hanging"]; piece: PieceFact; loss: number }
  | { type: MotifLabels["undefended"]; piece: PieceFact }
  | { type: MotifLabels["fork"]; attacker: PieceFact; targets: PieceFact[] }
  | {
      type: MotifLabels["absolutePin"] | MotifLabels["relativePin"];
      pinner: PieceFact;
      pinned: PieceFact;
      target: PieceFact;
    }
  | {
      type: MotifLabels["skewer"];
      attacker: PieceFact;
      front: PieceFact;
      back: PieceFact;
    }
  | {
      type: MotifLabels["discoveredAttack"] | MotifLabels["discoveredCheck"];
      moved: PieceFact;
      attacker: PieceFact;
      target: PieceFact;
    }
  | { type: MotifLabels["doubleCheck"]; king: PieceFact; checkers: PieceFact[] }
  | {
      type: MotifLabels["imminentMate"] | MotifLabels["backRankMate"];
      winner: Side;
      moves: number;
    }
  | {
      type: MotifLabels["overload"];
      defender: PieceFact;
      defended: PieceFact[];
    }
  | {
      type: MotifLabels["promotionThreat"];
      pawn: PieceFact;
      squares: SquareName[];
    };

/** Threat of the opponent the move did not parry (decision C17). */
export interface ThreatFact {
  /** Threatening move, from P0 with the turn given to the opponent. */
  san: string;
  pv: string[];
  /** Material won, in pawns, when the threat is not a mate. */
  gain?: number;
  mateIn?: number;
  motifs: MotifFact[];
}

export interface MoveFacts {
  /** Position after the move: 1 for the first move of the game. */
  ply: number;
  side: Side;
  played: { san: string; classification: string };
  evalBefore: EvalView;
  evalAfter: EvalView;
  /** Win% lost by the move, rounded. */
  winLoss: number;
  /** Best move of P0 and its line (the best move first). */
  best: { san: string; pv: string[] };
  /** Material along `best.pv`. */
  materialDelta: MaterialDelta;
  /**
   * Best reply of the opponent to the move played and its line (decision
   * C13); absent when the game is over after the move.
   */
  reply?: { san: string; pv: string[]; materialDelta: MaterialDelta };
  /** Motifs the best reply of the opponent creates. */
  allowed: MotifFact[];
  /** Motifs the best move would have created; empty when it was played. */
  missed: MotifFact[];
  /** Pieces of the player en prise after the move. */
  hanging: PieceFact[];
  threatIgnored?: ThreatFact;
  /** Opening of P0, when it is in the book (decision C16). */
  opening?: string;
}

/** A threat found by the coach service (docs/COACH.md §2). */
export interface ThreatInput {
  /** P0 with the turn given to the opponent. */
  fen: string;
  /** Best line of the opponent in that position, UCI. */
  pv: readonly string[];
  outcome: ThreatOutcome;
}

export interface MoveFactsInput {
  ply: number;
  move: ClassifiedMove;
  /** Evaluation of P0, best line first. */
  evalBefore: PositionEval;
  /** Best line of P1; unused, and may be null, when P1 is game over. */
  bestLineAfter: EngineLine | null;
  /** Threat still executable after the move, null without any. */
  threat: ThreatInput | null;
}

export function pieceFact(ref: PieceRef): PieceFact {
  return {
    piece: labels.pieces[ref.role],
    side: labels.sides[ref.color],
    square: ref.square,
  };
}

const pieceFacts = (refs: readonly PieceRef[]): PieceFact[] =>
  refs.map(pieceFact);

export function motifFact(motif: Motif): MotifFact {
  const names = labels.motifs;
  switch (motif.type) {
    case "hanging":
      return {
        type: names.hanging,
        piece: pieceFact(motif.piece),
        loss: motif.loss,
      };
    case "undefended":
      return { type: names.undefended, piece: pieceFact(motif.piece) };
    case "fork":
      return {
        type: names.fork,
        attacker: pieceFact(motif.attacker),
        targets: pieceFacts(motif.targets),
      };
    case "pin":
      return {
        type: motif.kind === "absolute" ? names.absolutePin : names.relativePin,
        pinner: pieceFact(motif.pinner),
        pinned: pieceFact(motif.pinned),
        target: pieceFact(motif.target),
      };
    case "skewer":
      return {
        type: names.skewer,
        attacker: pieceFact(motif.attacker),
        front: pieceFact(motif.front),
        back: pieceFact(motif.back),
      };
    case "discoveredAttack":
      return {
        type: motif.check ? names.discoveredCheck : names.discoveredAttack,
        moved: pieceFact(motif.moved),
        attacker: pieceFact(motif.attacker),
        target: pieceFact(motif.target),
      };
    case "doubleCheck":
      return {
        type: names.doubleCheck,
        king: pieceFact(motif.king),
        checkers: pieceFacts(motif.checkers),
      };
    case "imminentMate":
      return {
        type: motif.backRank ? names.backRankMate : names.imminentMate,
        winner: labels.sides[motif.winner],
        moves: motif.moves,
      };
    case "overload":
      return {
        type: names.overload,
        defender: pieceFact(motif.defender),
        defended: pieceFacts(motif.defended),
      };
    case "promotionThreat":
      return {
        type: names.promotionThreat,
        pawn: pieceFact(motif.pawn),
        squares: motif.squares,
      };
  }
}

/** `-0` becomes `0`. */
const noNegativeZero = (value: number): number => value + 0;

/** Score of White turned into the point of view of `player`. */
function evalView(score: Score, player: Color, winPercent: number): EvalView {
  const sign = player === "white" ? 1 : -1;
  const win = Math.round(winPercent);
  return score.kind === "cp"
    ? {
        pawns: noNegativeZero(Math.round((sign * score.value) / 10) / 10),
        winPercent: win,
      }
    : { mateIn: sign * score.value, winPercent: win };
}

/** Evaluation of P1: from the rules when the game is over. */
function evalAfterView(
  after: Position,
  bestLineAfter: EngineLine | null,
  player: Color,
  winPercent: number,
): EvalView {
  if (after.isCheckmate()) {
    return { mateIn: 0, winPercent: Math.round(winPercent) };
  }
  if (after.isStalemate() || !bestLineAfter) {
    return { pawns: 0, winPercent: Math.round(winPercent) };
  }
  return evalView(bestLineAfter.score, player, winPercent);
}

/** Opponent's piece taken by `move`, en passant included, and its square. */
function capture(
  pos: Position,
  move: NormalMove,
): { piece: Piece; square: number } | undefined {
  const mover = pos.board.get(move.from);
  const target = pos.board.get(move.to);
  if (target && target.color !== mover?.color) {
    return { piece: target, square: move.to };
  }
  if (mover?.role === "pawn" && move.to === pos.epSquare) {
    return {
      piece: { role: "pawn", color: opposite(mover.color) },
      square: move.to + (mover.color === "white" ? -8 : 8),
    };
  }
  return undefined;
}

interface LineFacts {
  /** French SAN of the legal moves of the line. */
  sans: string[];
  materialDelta: MaterialDelta;
}

/**
 * Moves of a line (UCI) from `fen` in French SAN, and the material of
 * `player` along it, against `balanceBefore`. Stops at an illegal move.
 */
function lineFacts(
  fen: string,
  pv: readonly string[],
  player: Color,
  balanceBefore: number,
): LineFacts {
  const pos = parsePosition(fen);
  const sans: string[] = [];
  const pieces: string[] = [];
  for (const uci of pv) {
    let move: NormalMove;
    try {
      move = parseLegalUci(pos, uci);
    } catch {
      break;
    }
    const taken = capture(pos, move);
    if (taken) {
      pieces.push(
        labels.capture(
          labels.pieces[taken.piece.role],
          makeSquare(taken.square),
          labels.sides[taken.piece.color],
        ),
      );
    }
    sans.push(frenchSan(makeSanAndPlay(pos, move)));
  }
  return {
    sans,
    materialDelta: {
      afterPv: materialBalance(pos.board, player) - balanceBefore,
      pieces,
    },
  };
}

/** Motifs created by the first move of a line from `pos`, if it is legal. */
function lineMotifs(pos: Position, uci: string | undefined): MotifFact[] {
  if (uci === undefined) {
    return [];
  }
  try {
    return findMoveMotifs(pos, parseLegalUci(pos, uci)).map(motifFact);
  } catch {
    return [];
  }
}

/** Announced mate of `winner` in a line from `fen`, as a motif. */
function mateMotif(
  fen: string,
  line: EngineLine | null | undefined,
  winner: Color,
): MotifFact[] {
  const mate = findImminentMate(fen, line ?? undefined);
  return mate && mate.winner === winner ? [motifFact(mate)] : [];
}

/** Facts of a classified move, docs/COACH.md §1. */
export function buildMoveFacts({
  ply,
  move,
  evalBefore,
  bestLineAfter,
  threat,
}: MoveFactsInput): MoveFacts {
  const player = move.color;
  const opponent = opposite(player);
  const before = parsePosition(move.fenBefore);
  const played = parseLegalUci(before, move.uci);
  const after = before.clone();
  const playedSan = frenchSan(makeSanAndPlay(after, played));
  const fenAfter = makeFen(after.toSetup());
  const balance = materialBalance(before.board, player);

  const bestLine = evalBefore.lines[0];
  const bestUci = bestLine?.pv[0];
  if (!bestLine || bestUci === undefined) {
    throw new Error(`Missing best move for ${move.fenBefore}`);
  }
  const best = lineFacts(
    move.fenBefore,
    bestLine.pv.slice(0, FACTS_PV_PLIES),
    player,
    balance,
  );

  const facts: MoveFacts = {
    ply,
    side: labels.sides[player],
    played: {
      san: playedSan,
      classification: fr.classifications[move.classification],
    },
    evalBefore: evalView(bestLine.score, player, move.winBefore),
    evalAfter: evalAfterView(after, bestLineAfter, player, move.winAfter),
    winLoss: Math.round(move.loss),
    best: { san: best.sans[0]!, pv: best.sans },
    materialDelta: best.materialDelta,
    allowed: [],
    missed: [],
    hanging: findHangingPieces(after.board, player).map((motif) =>
      pieceFact(motif.piece),
    ),
  };

  const gameOver = after.isCheckmate() || after.isStalemate();
  const replyUci = bestLineAfter?.pv[0];
  if (!gameOver && bestLineAfter && replyUci !== undefined) {
    const reply = lineFacts(
      fenAfter,
      bestLineAfter.pv.slice(0, FACTS_PV_PLIES),
      player,
      balance,
    );
    if (reply.sans.length > 0) {
      facts.reply = {
        san: reply.sans[0]!,
        pv: reply.sans,
        materialDelta: reply.materialDelta,
      };
    }
    // A mate of the opponent already announced in P0 was not allowed by
    // the move (decision C5).
    const mateStood = mateMotif(move.fenBefore, bestLine, opponent).length > 0;
    facts.allowed = [
      ...lineMotifs(after, replyUci),
      ...(mateStood ? [] : mateMotif(fenAfter, bestLineAfter, opponent)),
    ].sort(byMotifOrder);
  }

  if (!isSameMove(move.fenBefore, move.uci, bestUci)) {
    facts.missed = [
      ...lineMotifs(before, bestUci),
      ...mateMotif(move.fenBefore, bestLine, player),
    ].sort(byMotifOrder);
  }

  if (threat) {
    const line = lineFacts(
      threat.fen,
      threat.pv.slice(0, FACTS_PV_PLIES),
      opponent,
      materialBalance(parsePosition(threat.fen).board, opponent),
    );
    if (line.sans.length > 0) {
      facts.threatIgnored = {
        san: line.sans[0]!,
        pv: line.sans,
        ...(threat.outcome.mateIn === null
          ? { gain: threat.outcome.gain }
          : { mateIn: threat.outcome.mateIn }),
        motifs: lineMotifs(parsePosition(threat.fen), threat.pv[0]),
      };
    }
  }

  const opening = lookupOpening(move.fenBefore)?.name;
  if (opening !== undefined) {
    facts.opening = opening;
  }
  return facts;
}

/** Order of the motif types in docs/COACH.md §2. */
const MOTIF_FACT_ORDER: readonly string[] = [
  labels.motifs.hanging,
  labels.motifs.undefended,
  labels.motifs.fork,
  labels.motifs.absolutePin,
  labels.motifs.relativePin,
  labels.motifs.skewer,
  labels.motifs.discoveredAttack,
  labels.motifs.discoveredCheck,
  labels.motifs.doubleCheck,
  labels.motifs.imminentMate,
  labels.motifs.backRankMate,
  labels.motifs.overload,
  labels.motifs.promotionThreat,
];

function byMotifOrder(a: MotifFact, b: MotifFact): number {
  return MOTIF_FACT_ORDER.indexOf(a.type) - MOTIF_FACT_ORDER.indexOf(b.type);
}
