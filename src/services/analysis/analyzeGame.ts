// Game analysis pipeline, docs/ANALYSIS.md §8: evaluates the n + 1
// positions of a game (evaluation cache first, engine otherwise), then
// classifies the moves and stores the analysis.
import { makeFen } from "chessops/fen";
import { ALGO_VERSION, classifyGame } from "../../domain/classify.ts";
import { parsePosition, playUci } from "../../domain/position.ts";
import type { PositionEval } from "../../domain/types.ts";
import type { AnalysesRepo } from "../db/analysesRepo.ts";
import type { EvaluationsRepo } from "../db/evaluationsRepo.ts";
import type { AnalysisRecord } from "../db/schema.ts";
import type { EngineClient } from "../engine/EngineClient.ts";

/** Default engine depth, docs/ANALYSIS.md §8 and decision A3. */
export const DEFAULT_ANALYSIS_DEPTH = 18;

/** Depth presets of the settings page, decision A3. */
export const ANALYSIS_DEPTHS = [14, 18, 22] as const;

/** Lines per position: the second one is needed by Excellent (§5). */
export const ANALYSIS_MULTI_PV = 2;

/** The part of the engine client used by the analysis. */
export type AnalysisEngine = Pick<EngineClient, "analyse" | "stop">;

export interface GameAnalysisProgress {
  /** Positions evaluated so far, from the cache or by the engine. */
  done: number;
  /** Positions of the game: number of moves + 1. */
  total: number;
}

/** Rejection of an analysis cancelled through its abort signal. */
export class AnalysisCancelledError extends Error {
  constructor() {
    super("Analysis cancelled");
    this.name = "AnalysisCancelledError";
  }
}

export interface AnalyzeGameRequest {
  gameId: string;
  /** FEN of the initial position. */
  initialFen: string;
  /** Moves of the game, UCI. */
  moves: readonly string[];
  /** Engine depth. */
  depth: number;
  /** Cancels the analysis: the running search is stopped. */
  signal?: AbortSignal;
  onProgress?: (progress: GameAnalysisProgress) => void;
}

export interface AnalyzeGameDeps {
  engine: AnalysisEngine;
  evaluations: Pick<EvaluationsRepo, "findAtLeast" | "put">;
  analyses: Pick<AnalysesRepo, "get" | "put">;
  /** Opening book lookup, the lichess book by default. */
  isBook?: (fen: string) => boolean;
}

/** FENs of the n + 1 positions of a game, the initial one first. */
export function gamePositions(
  initialFen: string,
  moves: readonly string[],
): string[] {
  const pos = parsePosition(initialFen);
  const fens = [makeFen(pos.toSetup())];
  for (const uci of moves) {
    playUci(pos, uci);
    fens.push(makeFen(pos.toSetup()));
  }
  return fens;
}

function throwIfCancelled(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new AnalysisCancelledError();
  }
}

/**
 * Analyses a game at a depth. An analysis already stored for the game, the
 * depth and the current algorithm version is returned as is. Otherwise each
 * position is taken from the evaluation cache (same depth or deeper) or
 * searched by the engine and cached, then the moves are classified and the
 * analysis is stored.
 *
 * Cancelling stops the engine and rejects with `AnalysisCancelledError`:
 * the evaluations already computed stay cached, nothing else is written.
 */
export async function analyzeGame(
  request: AnalyzeGameRequest,
  deps: AnalyzeGameDeps,
): Promise<AnalysisRecord> {
  const { gameId, initialFen, moves, depth, signal, onProgress } = request;
  throwIfCancelled(signal);
  const existing = await deps.analyses.get(gameId, depth, ALGO_VERSION);
  if (existing) {
    return existing;
  }

  const fens = gamePositions(initialFen, moves);
  const total = fens.length;
  const evals: PositionEval[] = [];
  onProgress?.({ done: 0, total });
  for (const fen of fens) {
    throwIfCancelled(signal);
    evals.push(await evaluatePosition(fen, depth, deps, signal));
    onProgress?.({ done: evals.length, total });
  }

  const classification = classifyGame(
    { initialFen, moves, evals },
    deps.isBook,
  );
  throwIfCancelled(signal);
  const analysis: AnalysisRecord = { ...classification, gameId, depth };
  await deps.analyses.put(analysis);
  return analysis;
}

/** Evaluation of one position, from the cache or from the engine. */
async function evaluatePosition(
  fen: string,
  depth: number,
  deps: AnalyzeGameDeps,
  signal: AbortSignal | undefined,
): Promise<PositionEval> {
  const cached = await deps.evaluations.findAtLeast(fen, depth);
  throwIfCancelled(signal);
  if (cached) {
    return cached;
  }
  const pos = parsePosition(fen);
  if (pos.isCheckmate() || pos.isStalemate()) {
    // No move to search: the classification resolves the position from
    // the rules.
    return { fen, depth, lines: [] };
  }

  let stopped = false;
  const stop = () => {
    if (!stopped) {
      stopped = true;
      void deps.engine.stop();
    }
  };
  signal?.addEventListener("abort", stop);
  try {
    const result = await deps.engine.analyse(
      fen,
      { depth, multiPv: ANALYSIS_MULTI_PV },
      // A cancellation that came before the search started is applied as
      // soon as the engine reports it.
      () => {
        if (signal?.aborted) {
          stop();
        }
      },
    );
    // A stopped search is incomplete: it is not cached.
    throwIfCancelled(signal);
    await deps.evaluations.put(result);
    return result;
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}
