// State of the analysis page: current game, its analysis, current move,
// progress and review state (tab, orientation, previews, retry mode). The
// store owns the engines of the page: a pool of engines while a game is
// analysed, then a single one, kept from the pool or created on the first
// search of the retry mode or the coach, until `release()`.
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { makeFen } from "chessops/fen";
import { ALGO_VERSION, type ClassifiedMove } from "../domain/classify.ts";
import { parsePosition, playUci } from "../domain/position.ts";
import {
  isRetryAccepted,
  isSameMove,
  RETRY_UNDO_DELAY_MS,
  retryWinAfter,
} from "../domain/retry.ts";
import type { EngineLine } from "../domain/types.ts";
import {
  AnalysisCancelledError,
  ANALYSIS_ENGINE_COUNT,
  ANALYSIS_ENGINE_OPTIONS,
  ANALYSIS_MULTI_PV,
  analyzeGame,
  DEFAULT_ANALYSIS_DEPTH,
  type AnalysisEngine,
  type AnalyzeGameDeps,
  type GameAnalysisProgress,
} from "../services/analysis/analyzeGame.ts";
import {
  explainMove,
  type CoachNotice,
  type CoachUpdate,
  type ExplainMoveDeps,
} from "../services/coach/explainMove.ts";
import { listModels, streamChat } from "../services/coach/ollamaClient.ts";
import { isCoached } from "../services/coach/prompt.ts";
import {
  cachedSummary,
  summarizeGame,
} from "../services/coach/summarizeGame.ts";
import { analysesRepo } from "../services/db/analysesRepo.ts";
import { coachTextsRepo } from "../services/db/coachTextsRepo.ts";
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
import { EnginePool } from "../services/engine/EnginePool.ts";
import { connectStockfish } from "../services/engine/stockfishWorker.ts";
import { readMainline, type Mainline } from "../services/import/pgn.ts";
import { moveSound, type SoundId } from "../services/sound/moveSound.ts";
import { playSound } from "../services/sound/soundPlayer.ts";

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

export type ReviewTab = "report" | "moves";

/**
 * Position shown instead of the current move: a position of the principal
 * variation of the current move (after its move `index`), or the position
 * before the current move with the best move arrow.
 */
export type Preview = { kind: "line"; index: number } | { kind: "best" };

export type RetryStatus =
  /** The player is to move. */
  | "waiting"
  /** The attempted move is being evaluated. */
  | "evaluating"
  | "accepted"
  /** Rejected: the attempt is taken back after `RETRY_UNDO_DELAY_MS`. */
  | "rejected";

/** Retry mode, docs/UI.md §4 and decision R16. */
export interface RetryState {
  /** Index of the retried move; the current position stays after it. */
  moveIndex: number;
  status: RetryStatus;
  /** Attempted move (UCI) shown on the board, null when the player is to move. */
  attempt: string | null;
  /** The best move arrow is shown ("Voir la solution"). */
  solution: boolean;
}

/**
 * Explanation of the coach for the move leading to `ply` (docs/UI.md
 * decisions K1 to K4). `failed`: an unexpected error, nothing to show.
 */
export interface CoachState {
  ply: number;
  status: CoachUpdate["status"] | "failed";
  text: string;
  notice: CoachNotice | null;
}

/**
 * Summary of the game by the coach (docs/UI.md decisions K9 to K15);
 * `checking`: the cache is being read.
 */
export interface SummaryState {
  status: CoachUpdate["status"] | "checking";
  text: string;
  notice: CoachNotice | null;
}

/** Engine owned by the store, released with the page. */
export type OwnedEngine = AnalysisEngine & {
  init(): Promise<void>;
  dispose(): void;
};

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
  /** Tab of the report panel. */
  tab: ReviewTab;
  /** The board is turned away from the user's color. */
  flipped: boolean;
  preview: Preview | null;
  retry: RetryState | null;
  coach: CoachState | null;
  /** Null: the summary is not generated (button shown). */
  summary: SummaryState | null;
  /** Loads a game and its analysis at the current depth, if stored. */
  load(gameId: string): Promise<void>;
  /** Analyses the loaded game; does nothing if it is analysed or running. */
  start(): Promise<void>;
  /** Cancels the running analysis. */
  cancel(): void;
  /** Moves to a position, clamped to the game; ends previews and retries. */
  goTo(ply: number): void;
  /**
   * Moves one move forward or back with the sound of that move (docs/UI.md
   * §8); like `goTo`, ends previews and retries.
   */
  step(direction: 1 | -1): void;
  setTab(tab: ReviewTab): void;
  flip(): void;
  /** Shows the position after move `index` of the current variation. */
  previewLine(index: number): void;
  /** Shows the position before the current move with the best move arrow. */
  previewBest(): void;
  /** Ends the preview: back to the current move. */
  backToGame(): void;
  /** Starts the retry mode on the current move. */
  startRetry(): void;
  /** Plays an attempt (UCI) in the retry mode and evaluates it. */
  playRetry(uci: string): Promise<void>;
  /** Shows the best move arrow in the position before the retried move. */
  showSolution(): void;
  /** Leaves the retry mode, back to the retried move. */
  quitRetry(): void;
  /**
   * Explains the current move with the coach, when its category is
   * explained (decision C3). Does nothing if it is already explained or
   * being explained.
   */
  explain(): void;
  /** Abandons a running explanation; a finished one is kept. */
  stopExplaining(): void;
  /**
   * Shows the summary cached for the current model, if any (decision
   * K10). Does nothing once a summary is shown or running.
   */
  showCachedSummary(): void;
  /**
   * Summarizes the analysed game with the coach. Does nothing if it is
   * already summarized or being summarized.
   */
  summarize(): void;
  /** Abandons a running summary or cache check; a finished one is kept. */
  stopSummarizing(): void;
  /** Cancels everything, frees the engine and resets the state. */
  release(): void;
}

export interface AnalysisStoreDeps extends Omit<AnalyzeGameDeps, "engines"> {
  games: Pick<GamesRepo, "get">;
  settings: Pick<SettingsRepo, "get" | "set">;
  /** Engine of the retry mode and the coach, when none is kept. */
  createEngine(): OwnedEngine;
  /** Engine of the analysis pool (decision P1). */
  createAnalysisEngine(): OwnedEngine;
  coach: Pick<
    ExplainMoveDeps,
    "listModels" | "streamChat" | "savedModel" | "coachTexts"
  >;
  /** Plays a sound, if sounds are on (docs/UI.md §8). */
  playSound(sound: SoundId): void;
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
  | "tab"
  | "flipped"
  | "preview"
  | "retry"
  | "coach"
  | "summary"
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
  tab: "report",
  flipped: false,
  preview: null,
  retry: null,
  coach: null,
  summary: null,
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
  /** Engine of the retry mode and the coach; null while the pool runs. */
  let engine: OwnedEngine | null = null;
  /** Engines of the running analysis, null when none runs. */
  let pool: EnginePool<OwnedEngine> | null = null;
  /** Controller of the running analysis, null when none runs. */
  let running: AbortController | null = null;
  /** Incremented by every load and release: older loads are dropped. */
  let loadToken = 0;
  /** Incremented whenever an attempt is dropped: older results are ignored. */
  let retryToken = 0;
  /** An attempt is being searched by the engine. */
  let retrySearching = false;
  let undoTimer: ReturnType<typeof setTimeout> | null = null;
  /** Controller of the running explanation, null when none runs. */
  let explaining: AbortController | null = null;
  /** Controller of the running summary or cache check, null when none runs. */
  let summarizing: AbortController | null = null;

  /**
   * Ends the pool of the analysis: one engine is kept for the retry mode
   * and the coach, the others are freed.
   */
  const shrinkPool = () => {
    if (pool) {
      engine = pool.keepOne();
      pool = null;
    }
  };

  const abortRunning = () => {
    running?.abort();
    running = null;
    shrinkPool();
  };

  const disposeEngine = () => {
    pool?.dispose();
    pool = null;
    engine?.dispose();
    engine = null;
  };

  const abortExplaining = () => {
    explaining?.abort();
    explaining = null;
  };

  const abortSummarizing = () => {
    summarizing?.abort();
    summarizing = null;
  };

  /** Threat search of the coach (MultiPV 1), stopped when abandoned. */
  const coachSearch: ExplainMoveDeps["analyse"] = async (
    fen,
    depth,
    signal,
  ) => {
    engine ??= deps.createEngine();
    const current = engine;
    const stop = () => void current.stop();
    signal.addEventListener("abort", stop);
    try {
      return await current.analyse(fen, { depth, multiPv: 1 });
    } finally {
      signal.removeEventListener("abort", stop);
    }
  };

  /** Drops the attempt in progress: its search is stopped, its undo cancelled. */
  const dropAttempt = () => {
    retryToken++;
    if (undoTimer !== null) {
      clearTimeout(undoTimer);
      undoTimer = null;
    }
    if (retrySearching) {
      retrySearching = false;
      // The stopped search resolves early; its result is ignored, not cached.
      void engine?.stop();
    }
  };

  /** Mover's win% after an attempt: cache, rules, or the engine. */
  const attemptWinAfter = async (
    move: ClassifiedMove,
    uci: string,
    depth: number,
    token: number,
  ): Promise<number> => {
    const after = parsePosition(move.fenBefore);
    playUci(after, uci);
    const fenAfter = makeFen(after.toSetup());
    let bestLine: EngineLine | undefined;
    if (!after.isCheckmate() && !after.isStalemate()) {
      const cached = await deps.evaluations.findAtLeast(fenAfter, depth);
      if (token !== retryToken) {
        throw new AnalysisCancelledError();
      }
      if (cached) {
        bestLine = cached.lines[0];
      } else {
        engine ??= deps.createEngine();
        retrySearching = true;
        // MultiPV 2, as in the game analysis: the result is cached with
        // the other evaluations.
        const result = await engine
          .analyse(fenAfter, { depth, multiPv: ANALYSIS_MULTI_PV })
          .finally(() => {
            if (token === retryToken) {
              retrySearching = false;
            }
          });
        if (token !== retryToken) {
          throw new AnalysisCancelledError();
        }
        await deps.evaluations.put(result);
        bestLine = result.lines[0];
      }
    }
    return retryWinAfter(fenAfter, bestLine, move.color);
  };

  return createStore<AnalysisState>()((set, get) => ({
    ...INITIAL_DATA,

    async load(gameId) {
      abortRunning();
      dropAttempt();
      abortExplaining();
      abortSummarizing();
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
        await deps.settings.set("lastOpenedGameId", gameId);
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
      // The engine kept from a previous analysis joins the pool.
      const engines = [engine ?? deps.createAnalysisEngine()];
      while (engines.length < ANALYSIS_ENGINE_COUNT) {
        engines.push(deps.createAnalysisEngine());
      }
      engine = null;
      const enginePool = new EnginePool(engines);
      pool = enginePool;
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
          { ...deps, engines: enginePool },
        );
        if (running === controller) {
          running = null;
          shrinkPool();
          set({ analysis: result, status: "done", progress: null });
        }
      } catch (error) {
        if (running !== controller) {
          return;
        }
        running = null;
        if (isCancellation(error)) {
          shrinkPool();
          set({ status: "cancelled", progress: null });
        } else {
          // The engine state is unknown after a failure: the next analysis
          // starts new ones.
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
      dropAttempt();
      set({
        ply: Math.min(Math.max(0, Math.round(ply)), game.moves.length),
        preview: null,
        retry: null,
      });
    },

    step(direction) {
      const { game, analysis, ply } = get();
      const target = ply + direction;
      if (!game || target < 0 || target > game.moves.length) {
        return;
      }
      get().goTo(target);
      // Forward, the move just played; back, the move taken back.
      const move = analysis?.moves[direction === 1 ? ply : target];
      if (move) {
        deps.playSound(moveSound(move.fenBefore, move.uci));
      }
    },

    setTab(tab) {
      set({ tab });
    },

    flip() {
      set((state) => ({ flipped: !state.flipped }));
    },

    previewLine(index) {
      if (get().ply > 0 && get().retry === null) {
        set({ preview: { kind: "line", index } });
      }
    },

    previewBest() {
      if (get().ply > 0 && get().retry === null) {
        set({ preview: { kind: "best" } });
      }
    },

    backToGame() {
      set({ preview: null });
    },

    startRetry() {
      const { analysis, ply } = get();
      if (!analysis?.moves[ply - 1]) {
        return;
      }
      dropAttempt();
      set({
        preview: null,
        retry: {
          moveIndex: ply - 1,
          status: "waiting",
          attempt: null,
          solution: false,
        },
      });
    },

    async playRetry(uci) {
      const { retry, analysis, depth } = get();
      const move = retry && analysis?.moves[retry.moveIndex];
      if (!retry || !move || retry.attempt !== null || depth === null) {
        return;
      }
      const token = ++retryToken;
      const update = (changes: Partial<RetryState>) => {
        const current = get().retry;
        if (token === retryToken && current) {
          set({ retry: { ...current, ...changes } });
        }
      };
      update({ attempt: uci, status: "evaluating" });
      try {
        const before = await deps.evaluations.findAtLeast(
          move.fenBefore,
          depth,
        );
        const bestUci = before?.lines[0]?.pv[0];
        // The engine's best move is accepted as is (decision R16).
        const accepted =
          (bestUci !== undefined && isSameMove(move.fenBefore, uci, bestUci)) ||
          isRetryAccepted(
            move.winBefore,
            await attemptWinAfter(move, uci, depth, token),
          );
        if (token !== retryToken) {
          return;
        }
        if (accepted) {
          update({ status: "accepted" });
          deps.playSound(moveSound(move.fenBefore, uci));
          return;
        }
        update({ status: "rejected" });
        deps.playSound("refused");
        undoTimer = setTimeout(() => {
          undoTimer = null;
          update({ attempt: null });
        }, RETRY_UNDO_DELAY_MS);
      } catch (error) {
        if (token !== retryToken || isCancellation(error)) {
          return;
        }
        // The engine state is unknown after a failure: the attempt is taken
        // back and the next one starts a new engine.
        disposeEngine();
        update({ attempt: null, status: "waiting" });
      }
    },

    showSolution() {
      const { retry } = get();
      if (!retry) {
        return;
      }
      dropAttempt();
      set({
        retry: { ...retry, attempt: null, status: "waiting", solution: true },
      });
    },

    quitRetry() {
      dropAttempt();
      set({ retry: null });
    },

    explain() {
      const { gameId, analysis, ply, depth, coach } = get();
      const move = ply > 0 ? analysis?.moves[ply - 1] : undefined;
      if (
        gameId === null ||
        depth === null ||
        !move ||
        !isCoached(move.classification) ||
        (coach?.ply === ply && (coach.status === "done" || explaining !== null))
      ) {
        return;
      }
      abortExplaining();
      const controller = new AbortController();
      explaining = controller;
      const update = (state: Omit<CoachState, "ply">) => {
        if (explaining === controller) {
          set({ coach: { ply, ...state } });
        }
      };
      void explainMove(
        {
          gameId,
          ply,
          move,
          depth,
          signal: controller.signal,
          onUpdate: update,
        },
        { ...deps.coach, evaluations: deps.evaluations, analyse: coachSearch },
      )
        .catch(() => update({ status: "failed", text: "", notice: null }))
        .finally(() => {
          if (explaining === controller) {
            explaining = null;
          }
        });
    },

    stopExplaining() {
      if (explaining) {
        abortExplaining();
        set({ coach: null });
      }
    },

    showCachedSummary() {
      const { gameId, summary } = get();
      if (gameId === null || summary !== null || summarizing !== null) {
        return;
      }
      const controller = new AbortController();
      summarizing = controller;
      set({ summary: { status: "checking", text: "", notice: null } });
      void cachedSummary(gameId, deps.coach, controller.signal)
        .catch(() => null)
        .then((text) => {
          if (summarizing === controller) {
            summarizing = null;
            set({
              summary:
                text === null ? null : { status: "done", text, notice: null },
            });
          }
        });
    },

    summarize() {
      const { gameId, game, analysis, depth, summary } = get();
      if (
        gameId === null ||
        game === null ||
        analysis === null ||
        depth === null ||
        (summary !== null && summary.status !== "checking")
      ) {
        return;
      }
      abortSummarizing();
      const controller = new AbortController();
      summarizing = controller;
      const update = (state: SummaryState | null) => {
        if (summarizing === controller) {
          set({ summary: state });
        }
      };
      void summarizeGame(
        {
          gameId,
          analysis,
          userColor: game.record.userColor,
          result: game.record.result,
          depth,
          signal: controller.signal,
          onUpdate: update,
        },
        { ...deps.coach, evaluations: deps.evaluations, analyse: coachSearch },
      )
        // An unexpected error: back to the button (decision K15).
        .catch(() => update(null))
        .finally(() => {
          if (summarizing === controller) {
            summarizing = null;
          }
        });
    },

    stopSummarizing() {
      if (summarizing) {
        abortSummarizing();
        set({ summary: null });
      }
    },

    release() {
      loadToken++;
      dropAttempt();
      abortExplaining();
      abortSummarizing();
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
  createAnalysisEngine: () =>
    new EngineClient(connectStockfish, ANALYSIS_ENGINE_OPTIONS),
  coach: {
    listModels,
    streamChat,
    savedModel: () => settingsRepo.get("coachModel"),
    coachTexts: coachTextsRepo,
  },
  playSound,
});

export function useAnalysisStore<T>(selector: (state: AnalysisState) => T): T {
  return useStore(analysisStore, selector);
}
