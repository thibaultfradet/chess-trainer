// Game analysis pipeline, docs/ANALYSIS.md §8: evaluates the n + 1
// positions of a game (evaluation cache first, a pool of engines in
// parallel otherwise), then classifies the moves and stores the analysis.
import { makeFen } from "chessops/fen";
import { ALGO_VERSION, classifyGame } from "../../domain/classify.ts";
import { parsePosition, playUci } from "../../domain/position.ts";
import type { PositionEval } from "../../domain/types.ts";
import type { AnalysesRepo } from "../db/analysesRepo.ts";
import type { EvaluationsRepo } from "../db/evaluationsRepo.ts";
import type { AnalysisRecord } from "../db/schema.ts";
import type {
  EngineClient,
  EngineOptionValue,
  SearchOptions,
} from "../engine/EngineClient.ts";

/** Default engine depth, docs/ANALYSIS.md §8 and decision A3. */
export const DEFAULT_ANALYSIS_DEPTH = 18;

/** Depth presets of the settings page, decision A3. */
export const ANALYSIS_DEPTHS = [14, 18, 22] as const;

/** Lines per position: the second one is needed by Excellent (§5). */
export const ANALYSIS_MULTI_PV = 2;

/** Engines searching in parallel during an analysis, decision P1. */
export const ANALYSIS_ENGINE_COUNT = 4;

/** Options of each engine of the analysis, decision P1. */
export const ANALYSIS_ENGINE_OPTIONS: Record<string, EngineOptionValue> = {
  Threads: 2,
  Hash: 128,
};

/** The part of the engine client used by the analysis. */
export type AnalysisEngine = Pick<EngineClient, "analyse" | "stop">;

/** Engines of the analysis: a pool running each job on a free engine. */
export interface AnalysisEngines {
  run<T>(job: (engine: AnalysisEngine) => Promise<T>): Promise<T>;
  /** Stops the running searches and drops the queued jobs. */
  stop(): Promise<void>;
}

export interface GameAnalysisProgress {
  /** Positions evaluated so far, in any order, from the cache or by the engine. */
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
  /** Cancels the analysis: every engine is stopped. */
  signal?: AbortSignal;
  onProgress?: (progress: GameAnalysisProgress) => void;
}

export interface AnalyzeGameDeps {
  engines: AnalysisEngines;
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
 * searched by the engines and cached, then the moves are classified and the
 * analysis is stored.
 *
 * Cancelling stops every engine and rejects with `AnalysisCancelledError`
 * once the running searches have ended: the evaluations already computed
 * stay cached, nothing else is written. A failure stops the other searches
 * the same way, then rejects with its error.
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
  let done = 0;
  onProgress?.({ done, total });
  const evals = await evaluatePositions(fens, depth, deps, signal, () => {
    done += 1;
    onProgress?.({ done, total });
  });

  const classification = classifyGame(
    { initialFen, moves, evals },
    deps.isBook,
  );
  throwIfCancelled(signal);
  const analysis: AnalysisRecord = { ...classification, gameId, depth };
  await deps.analyses.put(analysis);
  return analysis;
}

/**
 * Evaluations of the positions, by index. The searches run on the engines
 * in parallel; the first failure or the cancellation stops them all, and
 * the call settles once each position has.
 */
async function evaluatePositions(
  fens: readonly string[],
  depth: number,
  deps: AnalyzeGameDeps,
  signal: AbortSignal | undefined,
  onEvaluated: () => void,
): Promise<PositionEval[]> {
  const stopping = new AbortController();
  const stop = () => {
    if (!stopping.signal.aborted) {
      stopping.abort();
      void deps.engines.stop();
    }
  };
  const failures: unknown[] = [];
  signal?.addEventListener("abort", stop);
  try {
    const cached = await Promise.all(
      fens.map((fen) => deps.evaluations.findAtLeast(fen, depth)),
    );
    throwIfCancelled(signal);
    const evals = await Promise.all(
      fens.map(async (fen, index) => {
        try {
          const evaluation =
            cached[index] ??
            (await evaluatePosition(fen, depth, deps, stopping.signal));
          onEvaluated();
          return evaluation;
        } catch (error) {
          // After a stop, the other positions only fail because of it.
          if (!stopping.signal.aborted) {
            failures.push(error);
            stop();
          }
          return null;
        }
      }),
    );
    throwIfCancelled(signal);
    if (failures.length > 0) {
      throw failures[0];
    }
    return evals.filter((evaluation) => evaluation !== null);
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}

/** Evaluation of a position missing from the cache: rules or engine. */
async function evaluatePosition(
  fen: string,
  depth: number,
  deps: AnalyzeGameDeps,
  signal: AbortSignal,
): Promise<PositionEval> {
  const pos = parsePosition(fen);
  if (pos.isCheckmate() || pos.isStalemate()) {
    // No move to search: the classification resolves the position from
    // the rules.
    return { fen, depth, lines: [] };
  }
  return deps.engines.run(async (engine) => {
    throwIfCancelled(signal);
    const result = await search(
      engine,
      fen,
      { depth, multiPv: ANALYSIS_MULTI_PV },
      signal,
    );
    await deps.evaluations.put(result);
    return result;
  });
}

/**
 * One search; the engines are stopped through the pool on cancellation. A
 * stopped search is incomplete: it rejects with `AnalysisCancelledError`
 * and is not cached.
 */
async function search(
  engine: AnalysisEngine,
  fen: string,
  options: SearchOptions,
  signal: AbortSignal,
): Promise<PositionEval> {
  let stopped = false;
  const result = await engine.analyse(fen, options, () => {
    // A search that started after the stop of the pool is stopped as soon
    // as the engine reports it.
    if (signal.aborted && !stopped) {
      stopped = true;
      void engine.stop();
    }
  });
  throwIfCancelled(signal);
  return result;
}
