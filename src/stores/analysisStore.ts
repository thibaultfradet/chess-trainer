// State of the analysis page: current game, its analysis, current move and
// progress. The store owns the engine of the page: one instance, created
// on the first analysis and reused until `release()`.
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { ALGO_VERSION } from "../domain/classify.ts";
import {
  AnalysisCancelledError,
  analyzeGame,
  DEFAULT_ANALYSIS_DEPTH,
  type AnalysisEngine,
  type AnalyzeGameDeps,
  type GameAnalysisProgress,
} from "../services/analysis/analyzeGame.ts";
import { analysesRepo } from "../services/db/analysesRepo.ts";
import { evaluationsRepo } from "../services/db/evaluationsRepo.ts";
import { gamesRepo, type GamesRepo } from "../services/db/gamesRepo.ts";
import type { AnalysisRecord, GameRecord } from "../services/db/schema.ts";
import {
  settingsRepo,
  type SettingsRepo,
} from "../services/db/settingsRepo.ts";
import {
  EngineCancelledError,
  EngineClient,
  EngineDisposedError,
} from "../services/engine/EngineClient.ts";
import { connectStockfish } from "../services/engine/stockfishWorker.ts";
import { readMainline, type Mainline } from "../services/import/pgn.ts";

export type AnalysisStatus =
  /** No game loaded. */
  | "idle"
  | "loading"
  /** The game was not found in the database. */
  | "notFound"
  /** Game loaded, no analysis at the current depth yet. */
  | "ready"
  | "analysing"
  | "cancelled"
  | "done"
  | "error";

export interface LoadedGame extends Mainline {
  record: GameRecord;
}

/** Engine owned by the store, released with the page. */
export type OwnedEngine = AnalysisEngine & { dispose(): void };

export interface AnalysisState {
  gameId: string | null;
  game: LoadedGame | null;
  /** Analysis depth, from the settings. */
  depth: number | null;
  analysis: AnalysisRecord | null;
  /** Current position: 0 is the initial one, i the one after move i. */
  ply: number;
  status: AnalysisStatus;
  progress: GameAnalysisProgress | null;
  /** Message of the last failure, when `status` is "error". */
  error: string | null;
  /** Loads a game and its analysis at the current depth, if stored. */
  load(gameId: string): Promise<void>;
  /** Analyses the loaded game; does nothing if it is analysed or running. */
  start(): Promise<void>;
  /** Cancels the running analysis. */
  cancel(): void;
  /** Moves to a position, clamped to the game. */
  goTo(ply: number): void;
  /** Cancels everything, frees the engine and resets the state. */
  release(): void;
}

export interface AnalysisStoreDeps extends Omit<AnalyzeGameDeps, "engine"> {
  games: Pick<GamesRepo, "get">;
  settings: Pick<SettingsRepo, "get">;
  createEngine(): OwnedEngine;
}

type Data = Pick<
  AnalysisState,
  | "gameId"
  | "game"
  | "depth"
  | "analysis"
  | "ply"
  | "status"
  | "progress"
  | "error"
>;

const INITIAL_DATA: Data = {
  gameId: null,
  game: null,
  depth: null,
  analysis: null,
  ply: 0,
  status: "idle",
  progress: null,
  error: null,
};

function isCancellation(error: unknown): boolean {
  return (
    error instanceof AnalysisCancelledError ||
    error instanceof EngineCancelledError ||
    error instanceof EngineDisposedError
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createAnalysisStore(deps: AnalysisStoreDeps) {
  let engine: OwnedEngine | null = null;
  /** Controller of the running analysis, null when none runs. */
  let running: AbortController | null = null;
  /** Incremented by every load and release: older loads are dropped. */
  let loadToken = 0;

  const abortRunning = () => {
    running?.abort();
    running = null;
  };

  const disposeEngine = () => {
    engine?.dispose();
    engine = null;
  };

  return createStore<AnalysisState>()((set, get) => ({
    ...INITIAL_DATA,

    async load(gameId) {
      abortRunning();
      const token = ++loadToken;
      set({ ...INITIAL_DATA, gameId, status: "loading" });
      try {
        const record = await deps.games.get(gameId);
        if (token !== loadToken) {
          return;
        }
        if (!record) {
          set({ status: "notFound" });
          return;
        }
        const game: LoadedGame = { record, ...readMainline(record.pgn) };
        const depth =
          (await deps.settings.get("analysisDepth")) ?? DEFAULT_ANALYSIS_DEPTH;
        const analysis = await deps.analyses.get(gameId, depth, ALGO_VERSION);
        if (token !== loadToken) {
          return;
        }
        set({
          game,
          depth,
          analysis: analysis ?? null,
          status: analysis ? "done" : "ready",
        });
      } catch (error) {
        if (token === loadToken) {
          set({ status: "error", error: messageOf(error) });
        }
      }
    },

    async start() {
      const { gameId, game, depth, analysis, status } = get();
      if (
        gameId === null ||
        game === null ||
        depth === null ||
        analysis !== null ||
        status === "analysing"
      ) {
        return;
      }
      engine ??= deps.createEngine();
      const controller = new AbortController();
      running = controller;
      set({
        status: "analysing",
        progress: { done: 0, total: game.moves.length + 1 },
        error: null,
      });
      try {
        const result = await analyzeGame(
          {
            gameId,
            initialFen: game.initialFen,
            moves: game.moves,
            depth,
            signal: controller.signal,
            onProgress: (progress) => {
              if (running === controller) {
                set({ progress });
              }
            },
          },
          { ...deps, engine },
        );
        if (running === controller) {
          running = null;
          set({ analysis: result, status: "done", progress: null });
        }
      } catch (error) {
        if (running !== controller) {
          return;
        }
        running = null;
        if (isCancellation(error)) {
          set({ status: "cancelled", progress: null });
        } else {
          // The engine state is unknown after a failure: the next analysis
          // starts a new one.
          disposeEngine();
          set({ status: "error", error: messageOf(error), progress: null });
        }
      }
    },

    cancel() {
      if (get().status !== "analysing") {
        return;
      }
      abortRunning();
      set({ status: "cancelled", progress: null });
    },

    goTo(ply) {
      const { game } = get();
      if (!game) {
        return;
      }
      set({ ply: Math.min(Math.max(0, Math.round(ply)), game.moves.length) });
    },

    release() {
      loadToken++;
      abortRunning();
      disposeEngine();
      set(INITIAL_DATA);
    },
  }));
}

export type AnalysisStore = ReturnType<typeof createAnalysisStore>;

export const analysisStore = createAnalysisStore({
  games: gamesRepo,
  settings: settingsRepo,
  evaluations: evaluationsRepo,
  analyses: analysesRepo,
  createEngine: () => new EngineClient(connectStockfish),
});

export function useAnalysisStore<T>(selector: (state: AnalysisState) => T): T {
  return useStore(analysisStore, selector);
}
