// Shared types of the analysis domain. Engine data is always expressed from
// White's point of view; the domain converts it to the point of view of the
// player concerned.

/**
 * Engine score from White's point of view.
 * - `cp`: centipawns, positive when White is better.
 * - `mate`: moves to mate, positive when White mates, negative when Black
 *   mates. Never 0: a checkmated position is resolved from the rules.
 */
export type Score =
  { kind: "cp"; value: number } | { kind: "mate"; value: number };

export interface EngineLine {
  /** 1-based rank of the line (MultiPV). */
  multipv: number;
  depth: number;
  score: Score;
  /** Principal variation, UCI moves. */
  pv: string[];
}

export interface PositionEval {
  fen: string;
  depth: number;
  /** Lines sorted by `multipv` (best line first). */
  lines: EngineLine[];
}

/**
 * Move classifications, in the evaluation order of docs/ANALYSIS.md §3.
 * French labels: Forcé, Théorie, Brillant, Excellent (seul bon coup),
 * Meilleur coup, Occasion manquée, Très bon, Bon, Imprécision, Erreur, Gaffe.
 */
export const CLASSIFICATIONS = [
  "forced",
  "book",
  "brilliant",
  "excellent",
  "best",
  "miss",
  "veryGood",
  "good",
  "inaccuracy",
  "mistake",
  "blunder",
] as const;

export type Classification = (typeof CLASSIFICATIONS)[number];
