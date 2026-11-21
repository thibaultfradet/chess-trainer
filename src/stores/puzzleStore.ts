// State of the puzzles page (docs/PUZZLES.md): import of the puzzles, the
// puzzle being solved, rating, hints, solution, analysis with Stockfish and
// history. The engine is created only for the analysis mode and freed when
// it ends.
import { opposite, type Color } from "chessops";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { nextHintStep, type HintStep } from "../domain/play/hint.ts";
import { parsePosition } from "../domain/position.ts";
import {
  INITIAL_PUZZLE_RATING,
  ratingAfterPuzzle,
  type Glicko2Rating,
} from "../domain/puzzles/rating.ts";
import { isSameMove } from "../domain/retry.ts";
import {
  DEFAULT_PUZZLE_DIFFICULTY,
  isPuzzleDifficulty,
  targetRating,
  type PuzzleDifficulty,
} from "../domain/puzzles/selection.ts";
import {
  fenAfterMove,
  isAcceptedMove,
  puzzlePositions,
  solverColor,
} from "../domain/puzzles/solution.ts";
import { isPuzzleTheme, type PuzzleTheme } from "../domain/puzzles/themes.ts";
import type { Score } from "../domain/types.ts";
import { DEFAULT_ANALYSIS_DEPTH } from "../services/analysis/analyzeGame.ts";
import {
  puzzleAttemptsRepo,
  puzzlesRepo,
  type PuzzleAttemptsRepo,
  type PuzzlesRepo,
} from "../services/db/puzzlesRepo.ts";
import type {
  PuzzleAttemptRecord,
  PuzzleFailure,
  PuzzleRecord,
} from "../services/db/schema.ts";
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
import { findPuzzle } from "../services/puzzles/findPuzzle.ts";
import {
  ensurePuzzles,
  fetchPuzzleFile,
  type ImportPuzzlesDeps,
} from "../services/puzzles/importPuzzles.ts";
import { moveSound, type SoundId } from "../services/sound/moveSound.ts";
import { playSound } from "../services/sound/soundPlayer.ts";

/** Delay before each move of the opponent (decision PB2, ms). */
export const OPPONENT_DELAY_MS = 500;
/** Delay before a wrong move is taken back (decision PB2, ms). */
export const WRONG_MOVE_DELAY_MS = 600;
/** Delay between the moves of « Voir la solution » (ms). */
export const SOLUTION_STEP_MS = 500;

export type PuzzleDataStatus = "loading" | "importing" | "ready" | "error";

export type PuzzlePhase =
  /** Looking for a puzzle. */
  | "searching"
  /** Waiting for a move of the opponent. */
  | "opponent"
  /** The user is to move. */
  | "solving"
  /** A wrong move is shown, then taken back. */
  | "wrong"
  /** « Voir la solution »: the rest of the line is being played. */
  | "showing"
  | "done"
  /** No puzzle left for the difficulty and the theme. */
  | "empty";

export type PuzzleOutcome = "success" | "failure";

/** Analysis mode, from the position given to the user. */
export interface PuzzleAnalysis {
  /** `fens[i]` is the position after `i` moves of `moves`. */
  fens: string[];
  moves: string[];
  /** Latest result of the engine on the current position. */
  evaluation: AnalysisEvaluation | null;
  engineError: boolean;
}

export interface AnalysisEvaluation {
  fen: string;
  /** From White's point of view. */
  score: Score;
  bestMove: string | null;
  depth: number;
}

/** Engine used by the store; `EngineClient` in the application. */
export type PuzzleEngine = Pick<EngineClient, "analyse" | "stop" | "dispose">;

export interface PuzzleState {
  data: PuzzleDataStatus;
  importDone: number;
  importTotal: number;
  rating: Glicko2Rating;
  difficulty: PuzzleDifficulty;
  theme: PuzzleTheme | null;
  puzzle: PuzzleRecord | null;
  /** Replay from the history: neither rated nor recorded (decision PB5). */
  replay: boolean;
  /** Positions of the puzzle line: `line[i]` after `i` moves. */
  line: string[];
  /** Moves of the line played on the board. */
  ply: number;
  /** Move off the line shown on the board: wrong move or another mate. */
  extra: { uci: string; fen: string } | null;
  phase: PuzzlePhase;
  /** Known at the first mistake, hint or solution, or at the end. */
  outcome: PuzzleOutcome | null;
  hintStep: HintStep;
  /** Ratings around the recorded attempt. */
  ratingUpdate: { before: Glicko2Rating; after: Glicko2Rating } | null;
  flipped: boolean;
  analysis: PuzzleAnalysis | null;
  /** Rated attempts, oldest first (« Historique » tab). */
  attempts: PuzzleAttemptRecord[];
  /** Imports the puzzles if needed, loads the settings and a puzzle. */
  init(): Promise<void>;
  setDifficulty(difficulty: PuzzleDifficulty): void;
  setTheme(theme: PuzzleTheme | null): void;
  /** A move of the user (UCI), on the puzzle or in the analysis. */
  move(uci: string): void;
  hint(): void;
  showSolution(): void;
  next(): void;
  /** Replays a puzzle of the history. */
  replayPuzzle(id: string): void;
  flip(): void;
  startAnalysis(): void;
  undoAnalysisMove(): void;
  stopAnalysis(): void;
  /** Ends everything, frees the engine and resets the state. */
  release(): void;
}

export interface PuzzleStoreDeps {
  settings: Pick<SettingsRepo, "get" | "set">;
  puzzles: Pick<
    PuzzlesRepo,
    | "get"
    | "idsInRange"
    | "inRange"
    | "countWithTheme"
    | "withTheme"
    | "clear"
    | "bulkPut"
    | "count"
  >;
  attempts: Pick<PuzzleAttemptsRepo, "add" | "all">;
  fetchJson: ImportPuzzlesDeps["fetchJson"];
  createEngine(): PuzzleEngine;
  /** Wall-clock time in ms since epoch. */
  now(): number;
  /** Uniform random number in [0, 1). */
  random(): number;
  playSound(sound: SoundId): void;
}

type PuzzleData = Pick<
  PuzzleState,
  | "puzzle"
  | "replay"
  | "line"
  | "ply"
  | "extra"
  | "phase"
  | "outcome"
  | "hintStep"
  | "ratingUpdate"
  | "flipped"
  | "analysis"
>;

const NO_PUZZLE: PuzzleData = {
  puzzle: null,
  replay: false,
  line: [],
  ply: 0,
  extra: null,
  phase: "searching",
  outcome: null,
  hintStep: 0,
  ratingUpdate: null,
  flipped: false,
  analysis: null,
};

type Data = PuzzleData &
  Pick<
    PuzzleState,
    | "data"
    | "importDone"
    | "importTotal"
    | "rating"
    | "difficulty"
    | "theme"
    | "attempts"
  >;

const INITIAL_DATA: Data = {
  ...NO_PUZZLE,
  data: "loading",
  importDone: 0,
  importTotal: 0,
  rating: INITIAL_PUZZLE_RATING,
  difficulty: DEFAULT_PUZZLE_DIFFICULTY,
  theme: null,
  attempts: [],
};

/** Position shown on the board. */
export function boardFen(
  state: Pick<PuzzleState, "line" | "ply" | "extra" | "analysis">,
): string {
  if (state.analysis) {
    return state.analysis.fens.at(-1) ?? "";
  }
  return state.extra?.fen ?? state.line[state.ply] ?? "";
}

/** Last move shown on the board, UCI. */
export function boardLastMove(
  state: Pick<PuzzleState, "puzzle" | "ply" | "extra" | "analysis">,
): string | undefined {
  if (state.analysis) {
    return state.analysis.moves.at(-1) ?? state.puzzle?.moves[0];
  }
  if (state.extra) {
    return state.extra.uci;
  }
  return state.ply > 0 ? state.puzzle?.moves[state.ply - 1] : undefined;
}

/** Color of the solver, null without a puzzle. */
export function puzzleSolver(state: Pick<PuzzleState, "puzzle">): Color | null {
  return state.puzzle ? solverColor(state.puzzle) : null;
}

/** Expected move of the solver, while the user is to move. */
export function expectedMove(
  state: Pick<PuzzleState, "puzzle" | "ply" | "phase">,
): string | null {
  return state.phase === "solving"
    ? (state.puzzle?.moves[state.ply] ?? null)
    : null;
}

function isCancellation(error: unknown): boolean {
  return (
    error instanceof EngineCancelledError ||
    error instanceof EngineDisposedError
  );
}

function isGlicko2Rating(value: unknown): value is Glicko2Rating {
  const rating = value as Partial<Glicko2Rating> | null;
  return (
    typeof rating === "object" &&
    rating !== null &&
    [rating.rating, rating.deviation, rating.volatility].every(
      (number) => typeof number === "number" && Number.isFinite(number),
    )
  );
}

export function createPuzzleStore(deps: PuzzleStoreDeps) {
  let engine: PuzzleEngine | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** Incremented by every init and release: older loads are dropped. */
  let loadToken = 0;
  /** Incremented whenever a puzzle starts or ends: older timers drop. */
  let puzzleToken = 0;
  /** Incremented whenever the running evaluation must be dropped. */
  let evalToken = 0;
  /** Running import, shared by the inits that come during it. */
  let importing: Promise<void> | null = null;
  /** Puzzles already attempted or shown, never proposed again. */
  let seen = new Set<string>();

  return createStore<PuzzleState>()((set, get) => {
    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const later = (delay: number, action: () => void) => {
      clearTimer();
      const token = puzzleToken;
      timer = setTimeout(() => {
        timer = null;
        if (token === puzzleToken) {
          action();
        }
      }, delay);
    };

    const disposeEngine = () => {
      evalToken++;
      engine?.dispose();
      engine = null;
    };

    const sound = (fen: string, uci: string) => {
      try {
        deps.playSound(moveSound(fen, uci));
      } catch {
        // Illegal move: no sound.
      }
    };

    /** Rates and records the attempt, once (decision PB3). */
    const settle = (success: boolean, failure: PuzzleFailure | null) => {
      const state = get();
      const { puzzle } = state;
      if (puzzle === null || state.outcome !== null) {
        return;
      }
      if (state.replay) {
        set({ outcome: success ? "success" : "failure" });
        return;
      }
      const before = state.rating;
      const after = ratingAfterPuzzle(before, puzzle, success);
      const attempt: PuzzleAttemptRecord = {
        puzzleId: puzzle.id,
        playedAt: deps.now(),
        success,
        failure,
        puzzleRating: puzzle.rating,
        themes: puzzle.themes,
        ratingBefore: before,
        ratingAfter: after,
      };
      set({
        outcome: success ? "success" : "failure",
        rating: after,
        ratingUpdate: { before, after },
        attempts: [...state.attempts, attempt],
      });
      void deps.settings.set("puzzleRating", after).catch(() => undefined);
      void deps.attempts.add(attempt).catch(() => undefined);
    };

    const finish = () => {
      clearTimer();
      settle(true, null);
      set({ phase: "done", hintStep: 0 });
    };

    /** Plays the next move of the line on the board. */
    const playLineMove = () => {
      const { puzzle, line, ply } = get();
      const uci = puzzle?.moves[ply];
      const fen = line[ply];
      if (uci === undefined || fen === undefined) {
        return;
      }
      sound(fen, uci);
      set({ ply: ply + 1, extra: null, hintStep: 0 });
    };

    /** The opponent's move, then the user's turn (or the end). */
    const opponentMove = () => {
      set({ phase: "opponent" });
      later(OPPONENT_DELAY_MS, () => {
        playLineMove();
        const { ply, puzzle } = get();
        if (puzzle && ply >= puzzle.moves.length) {
          finish();
        } else {
          set({ phase: "solving" });
        }
      });
    };

    const start = (puzzle: PuzzleRecord, replay: boolean) => {
      puzzleToken++;
      clearTimer();
      disposeEngine();
      seen.add(puzzle.id);
      set({
        ...NO_PUZZLE,
        puzzle,
        replay,
        line: puzzlePositions(puzzle),
      });
      opponentMove();
    };

    const loadNext = async () => {
      puzzleToken++;
      clearTimer();
      disposeEngine();
      // The previous position stays on the board until the next puzzle.
      set({
        phase: "searching",
        extra: null,
        outcome: null,
        hintStep: 0,
        ratingUpdate: null,
        analysis: null,
      });
      const token = puzzleToken;
      const { rating, difficulty, theme } = get();
      try {
        const puzzle = await findPuzzle(
          { puzzles: deps.puzzles, random: deps.random },
          {
            target: targetRating(rating.rating, difficulty),
            theme,
            exclude: seen,
          },
        );
        if (token !== puzzleToken) {
          return;
        }
        if (puzzle === null) {
          set({ phase: "empty" });
        } else {
          start(puzzle, false);
        }
      } catch {
        if (token === puzzleToken) {
          set({ data: "error" });
        }
      }
    };

    /** Shows the rest of the line, one move at a time. */
    const stepSolution = () => {
      const { puzzle, ply } = get();
      if (puzzle === null) {
        return;
      }
      if (ply >= puzzle.moves.length) {
        finish();
        return;
      }
      later(SOLUTION_STEP_MS, () => {
        playLineMove();
        stepSolution();
      });
    };

    const evaluate = () => {
      const { analysis } = get();
      const fen = analysis?.fens.at(-1);
      if (!engine || !analysis || fen === undefined) {
        return;
      }
      const token = ++evalToken;
      void deps.settings
        .get("analysisDepth")
        .then((depth) =>
          engine?.analyse(
            fen,
            {
              depth: depth ?? DEFAULT_ANALYSIS_DEPTH,
              multiPv: 1,
              preempt: true,
            },
            ({ eval: positionEval }) => {
              const line = positionEval.lines[0];
              if (token !== evalToken || !line) {
                return;
              }
              set((state) =>
                state.analysis
                  ? {
                      analysis: {
                        ...state.analysis,
                        evaluation: {
                          fen,
                          score: line.score,
                          bestMove: line.pv[0] ?? null,
                          depth: line.depth,
                        },
                      },
                    }
                  : {},
              );
            },
          ),
        )
        .catch((error: unknown) => {
          if (token !== evalToken || isCancellation(error)) {
            return;
          }
          disposeEngine();
          set((state) =>
            state.analysis
              ? { analysis: { ...state.analysis, engineError: true } }
              : {},
          );
        });
    };

    return {
      ...INITIAL_DATA,

      async init() {
        const token = ++loadToken;
        let saved: [unknown, unknown, unknown, PuzzleAttemptRecord[]];
        try {
          saved = await Promise.all([
            deps.settings.get("puzzleRating"),
            deps.settings.get("puzzleDifficulty"),
            deps.settings.get("puzzleTheme"),
            deps.attempts.all(),
          ]);
        } catch {
          if (token === loadToken) {
            set({ data: "error" });
          }
          return;
        }
        if (token !== loadToken) {
          return;
        }
        const [rating, difficulty, theme, attempts] = saved;
        seen = new Set(attempts.map((attempt) => attempt.puzzleId));
        set({
          rating: isGlicko2Rating(rating) ? rating : INITIAL_PUZZLE_RATING,
          difficulty: isPuzzleDifficulty(difficulty)
            ? difficulty
            : DEFAULT_PUZZLE_DIFFICULTY,
          theme:
            typeof theme === "string" && isPuzzleTheme(theme) ? theme : null,
          attempts,
          data: "importing",
        });
        importing ??= ensurePuzzles(
          {
            fetchJson: deps.fetchJson,
            puzzles: deps.puzzles,
            settings: deps.settings,
          },
          (done, total) => set({ importDone: done, importTotal: total }),
        ).finally(() => {
          importing = null;
        });
        try {
          await importing;
        } catch {
          if (token === loadToken) {
            set({ data: "error" });
          }
          return;
        }
        if (token !== loadToken) {
          return;
        }
        set({ data: "ready" });
        await loadNext();
      },

      setDifficulty(difficulty) {
        set({ difficulty });
        void deps.settings
          .set("puzzleDifficulty", difficulty)
          .catch(() => undefined);
        if (get().data === "ready") {
          void loadNext();
        }
      },

      setTheme(theme) {
        set({ theme });
        void deps.settings.set("puzzleTheme", theme).catch(() => undefined);
        if (get().data === "ready") {
          void loadNext();
        }
      },

      move(uci) {
        const state = get();
        if (state.analysis) {
          const fen = state.analysis.fens.at(-1);
          if (fen === undefined) {
            return;
          }
          let after: string;
          try {
            after = fenAfterMove(fen, uci);
          } catch {
            return;
          }
          sound(fen, uci);
          set({
            analysis: {
              ...state.analysis,
              fens: [...state.analysis.fens, after],
              moves: [...state.analysis.moves, uci],
              evaluation: null,
            },
          });
          evaluate();
          return;
        }
        const expected = expectedMove(state);
        const fen = state.line[state.ply];
        if (expected === null || fen === undefined) {
          return;
        }
        if (!isAcceptedMove(fen, uci, expected)) {
          let after: string;
          try {
            after = fenAfterMove(fen, uci);
          } catch {
            return;
          }
          deps.playSound("refused");
          settle(false, "mistake");
          set({ phase: "wrong", extra: { uci, fen: after }, hintStep: 0 });
          later(WRONG_MOVE_DELAY_MS, () =>
            set({ phase: "solving", extra: null }),
          );
          return;
        }
        if (isSameMove(fen, uci, expected)) {
          playLineMove();
        } else {
          // Another checkmate: the puzzle ends on it.
          sound(fen, uci);
          set({ extra: { uci, fen: fenAfterMove(fen, uci) }, hintStep: 0 });
          finish();
          return;
        }
        const { ply, puzzle } = get();
        if (puzzle && ply >= puzzle.moves.length) {
          finish();
        } else {
          opponentMove();
        }
      },

      hint() {
        const { phase, hintStep } = get();
        if (phase !== "solving" || hintStep === 2) {
          return;
        }
        settle(false, "hint");
        set({ hintStep: nextHintStep(hintStep) });
      },

      showSolution() {
        const { phase, ply } = get();
        // Not before the opponent's first move: the puzzle is not shown yet.
        const active =
          phase === "solving" || phase === "wrong" || phase === "opponent";
        if (!active || ply === 0) {
          return;
        }
        clearTimer();
        settle(false, "solution");
        set({ phase: "showing", extra: null, hintStep: 0 });
        stepSolution();
      },

      next() {
        if (get().data === "ready") {
          void loadNext();
        }
      },

      replayPuzzle(id) {
        if (get().data !== "ready") {
          return;
        }
        puzzleToken++;
        clearTimer();
        const token = puzzleToken;
        void deps.puzzles.get(id).then((puzzle) => {
          if (puzzle && token === puzzleToken) {
            start(puzzle, true);
          }
        });
      },

      flip() {
        set((state) => ({ flipped: !state.flipped }));
      },

      startAnalysis() {
        const { phase, line, analysis } = get();
        const startFen = line[1];
        if (phase !== "done" || analysis || startFen === undefined) {
          return;
        }
        disposeEngine();
        set({
          analysis: {
            fens: [startFen],
            moves: [],
            evaluation: null,
            engineError: false,
          },
        });
        try {
          engine = deps.createEngine();
        } catch {
          set({
            analysis: {
              fens: [startFen],
              moves: [],
              evaluation: null,
              engineError: true,
            },
          });
          return;
        }
        evaluate();
      },

      undoAnalysisMove() {
        const { analysis } = get();
        if (!analysis || analysis.moves.length === 0) {
          return;
        }
        set({
          analysis: {
            ...analysis,
            fens: analysis.fens.slice(0, -1),
            moves: analysis.moves.slice(0, -1),
            evaluation: null,
          },
        });
        evaluate();
      },

      stopAnalysis() {
        disposeEngine();
        set({ analysis: null });
      },

      release() {
        loadToken++;
        puzzleToken++;
        clearTimer();
        disposeEngine();
        set(INITIAL_DATA);
      },
    };
  });
}

export type PuzzleStore = ReturnType<typeof createPuzzleStore>;

/** Side to move of the position on the board. */
export function boardTurn(state: Parameters<typeof boardFen>[0]): Color {
  const fen = boardFen(state);
  return fen === "" ? "white" : parsePosition(fen).turn;
}

/** Orientation of the board: the solver at the bottom, unless flipped. */
export function boardOrientation(
  state: Pick<PuzzleState, "puzzle" | "flipped">,
): Color {
  const solver = puzzleSolver(state) ?? "white";
  return state.flipped ? opposite(solver) : solver;
}

export const puzzleStore = createPuzzleStore({
  settings: settingsRepo,
  puzzles: puzzlesRepo,
  attempts: puzzleAttemptsRepo,
  fetchJson: fetchPuzzleFile,
  createEngine: () => new EngineClient(connectStockfish),
  now: () => Date.now(),
  random: () => Math.random(),
  playSound,
});

export function usePuzzleStore<T>(selector: (state: PuzzleState) => T): T {
  return useStore(puzzleStore, selector);
}
