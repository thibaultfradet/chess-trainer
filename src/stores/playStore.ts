// State of the play page, docs/BOT.md and docs/UI.md §6: setup, game
// against the bot, clocks, hints, undos and end of the game. The store owns
// the two engines of the page: the limited bot and a full-strength engine
// for the evaluation bar and the hints. They are created with the first
// game and reused until `release()`.
import type { Color } from "chessops";
import { INITIAL_FEN, makeFen } from "chessops/fen";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import {
  flaggedSide,
  newClock,
  pressClock,
  startClock,
  stopClock,
  timeControlOf,
  timeToFlag,
  type ClockState,
  type TimeControlId,
} from "../domain/play/clock.ts";
import {
  positionEnd,
  resignationEnd,
  timeoutEnd,
  type GameEnd,
} from "../domain/play/gameEnd.ts";
import { nextHintStep, type HintStep } from "../domain/play/hint.ts";
import { countLegalMoves } from "../domain/classify.ts";
import {
  bestWinPercent,
  candidatesFromEval,
  pickHumanMove,
} from "../domain/play/humanMove.ts";
import {
  BOT_ENGINE_OPTIONS,
  botDelay,
  candidateMultiPv,
  candidateSearch,
  DEFAULT_BOT_TIER,
  HUMAN_TIER_PROBABILITIES,
  isBotTier,
  MAXIMUM_SEARCH,
  tierElo,
  type BotTier,
} from "../domain/play/tiers.ts";
import { undoPlies } from "../domain/play/undo.ts";
import { parsePosition, playUci } from "../domain/position.ts";
import type { Score } from "../domain/types.ts";
import { gamesRepo, type GamesRepo } from "../services/db/gamesRepo.ts";
import type { PlaySetup, Usernames } from "../services/db/schema.ts";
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
import { loadUsernames } from "../services/import/usernames.ts";
import {
  botGameId,
  botGameRecord,
  userPlayerName,
} from "../services/play/botGame.ts";
import { moveSound, type SoundId } from "../services/sound/moveSound.ts";
import { playSound } from "../services/sound/soundPlayer.ts";

export type PlayStatus =
  /** Loading the last choices. */
  | "loading"
  /** Choosing the tier, color and time control. */
  | "setup"
  | "playing"
  | "over"
  /** Interrupted by an engine failure, not recorded (decision B9). */
  | "aborted";

/** Depth of the full-strength engine: evaluation bar and hints (§3). */
export const HINT_DEPTH = 16;

/** Choices of the first visit (decisions J2 and H6, docs/UI.md §6). */
export const DEFAULT_PLAY_SETUP: PlaySetup = {
  tier: DEFAULT_BOT_TIER,
  color: "white",
  timeControl: "none",
};

export interface PlayGame {
  tier: BotTier;
  userColor: Color;
  timeControl: TimeControlId;
  /** Start of the game, ms since epoch. */
  startedAt: number;
  userName: string;
}

/** Score of a position, from White's point of view. */
export interface PlayEvaluation {
  fen: string;
  score: Score;
}

/** Best move of a position where the user is to move, for the hint. */
export interface BestMove {
  fen: string;
  uci: string;
}

/** Engine used by the store; `EngineClient` in the application. */
export type PlayEngine = Pick<
  EngineClient,
  "setOptions" | "analyse" | "bestMove" | "stop" | "dispose"
>;

export interface PlayState {
  status: PlayStatus;
  setup: PlaySetup;
  /** Name of the user in the strips and the PGN. */
  userName: string;
  game: PlayGame | null;
  /** Moves from the initial position, UCI. */
  moves: string[];
  /** Positions: `fens[i]` is the position after `i` moves. */
  fens: string[];
  /** Null without a clock. */
  clock: ClockState | null;
  /** The bot is searching or waiting for its simulated delay. */
  botThinking: boolean;
  hintStep: HintStep;
  hintsUsed: number;
  undosUsed: number;
  /** Latest evaluation of the full-strength engine. */
  evaluation: PlayEvaluation | null;
  /** Best move of the current position, once its search is done. */
  bestMove: BestMove | null;
  /** The evaluation bar is shown (eye button, hidden at the start). */
  evalVisible: boolean;
  /** The board is turned away from the user's color. */
  flipped: boolean;
  end: GameEnd | null;
  /** The result modal is open. */
  resultOpen: boolean;
  /** Id of the recorded game, once saved. */
  savedGameId: string | null;
  /** Loads the last choices and the user's name. */
  init(): Promise<void>;
  /** Changes and saves the choices made before the game. */
  setSetup(changes: Partial<PlaySetup>): void;
  /** Starts a game with the current choices. */
  start(): void;
  /** Plays a move of the user (UCI). */
  move(uci: string): void;
  /** « Indice »: shows the piece to move, then the move. */
  hint(): void;
  /** « Annuler le coup ». */
  undo(): void;
  resign(): void;
  toggleEval(): void;
  flip(): void;
  closeResult(): void;
  /** Back to the setup, after a game. */
  newGame(): void;
  /** Ends everything, frees the engines and resets the state. */
  release(): void;
}

export interface PlayStoreDeps {
  settings: Pick<SettingsRepo, "get" | "set">;
  games: Pick<GamesRepo, "add">;
  loadUsernames(): Promise<Usernames>;
  createEngine(): PlayEngine;
  /** Monotonic time in ms, for the clocks. */
  now(): number;
  /** Wall-clock time in ms since epoch, for the date of the game. */
  wallClock(): number;
  /** Uniform random number in [0, 1). */
  random(): number;
  uuid(): string;
  /** Plays a sound, if sounds are on (docs/UI.md §8). */
  playSound(sound: SoundId): void;
}

type GameData = Pick<
  PlayState,
  | "game"
  | "moves"
  | "fens"
  | "clock"
  | "botThinking"
  | "hintStep"
  | "hintsUsed"
  | "undosUsed"
  | "evaluation"
  | "bestMove"
  | "evalVisible"
  | "flipped"
  | "end"
  | "resultOpen"
  | "savedGameId"
>;

const NO_GAME: GameData = {
  game: null,
  moves: [],
  fens: [INITIAL_FEN],
  clock: null,
  botThinking: false,
  hintStep: 0,
  hintsUsed: 0,
  undosUsed: 0,
  evaluation: null,
  bestMove: null,
  evalVisible: false,
  flipped: false,
  end: null,
  resultOpen: false,
  savedGameId: null,
};

type Data = GameData & Pick<PlayState, "status" | "setup" | "userName">;

const INITIAL_DATA: Data = {
  ...NO_GAME,
  status: "loading",
  setup: DEFAULT_PLAY_SETUP,
  userName: userPlayerName({ chesscom: "", lichess: "" }),
};

/** Side to move of a FEN. */
export function sideToMove(fen: string): Color {
  return fen.split(" ")[1] === "b" ? "black" : "white";
}

/** Current position of a game. */
export function currentFen(state: Pick<PlayState, "fens">): string {
  return state.fens.at(-1) ?? INITIAL_FEN;
}

/** « Indice » is available: the user is to move and the move is not shown. */
export function canHint(
  state: Pick<PlayState, "status" | "game" | "fens" | "hintStep">,
): boolean {
  return (
    state.status === "playing" &&
    state.game !== null &&
    sideToMove(currentFen(state)) === state.game.userColor &&
    state.hintStep < 2
  );
}

/** « Annuler le coup » is available: the user has a move to take back. */
export function canUndo(
  state: Pick<PlayState, "status" | "game" | "fens" | "moves">,
): boolean {
  return (
    state.status === "playing" &&
    state.game !== null &&
    undoPlies(
      sideToMove(currentFen(state)),
      state.game.userColor,
      state.moves.length,
    ) > 0
  );
}

function isCancellation(error: unknown): boolean {
  return (
    error instanceof EngineCancelledError ||
    error instanceof EngineDisposedError
  );
}

/**
 * Move of the bot: Stockfish's best move on Maximum, otherwise a candidate
 * drawn with the probabilities of the tier (docs/BOT.md §1).
 */
async function searchBotMove(
  engine: PlayEngine,
  fen: string,
  tier: BotTier,
  random: () => number,
): Promise<string> {
  if (tier === "maximum") {
    return engine.bestMove(fen, { ...MAXIMUM_SEARCH, preempt: true });
  }
  const elo = tierElo(tier);
  const search = candidateSearch(elo);
  const positionEval = await engine.analyse(fen, {
    depth: search.depth,
    multiPv: candidateMultiPv(search, countLegalMoves(parsePosition(fen))),
    preempt: true,
  });
  return pickHumanMove(
    candidatesFromEval(positionEval),
    HUMAN_TIER_PROBABILITIES[elo],
    random,
    bestWinPercent(positionEval),
  ).uci;
}

export function createPlayStore(deps: PlayStoreDeps) {
  let bot: PlayEngine | null = null;
  let full: PlayEngine | null = null;
  /** Incremented by every load and release: older loads are dropped. */
  let loadToken = 0;
  /** Incremented when a game starts or ends: older results are dropped. */
  let gameToken = 0;
  /** Incremented whenever the pending move of the bot must be dropped. */
  let botToken = 0;
  /** Incremented whenever the running evaluation must be dropped. */
  let evalToken = 0;
  let botTimer: ReturnType<typeof setTimeout> | null = null;
  let flagTimer: ReturnType<typeof setTimeout> | null = null;
  /** Clock when each position was reached, for the undo (decision B11). */
  let clockHistory: ClockState[] = [];

  return createStore<PlayState>()((set, get) => {
    const disposeEngines = () => {
      bot?.dispose();
      full?.dispose();
      bot = null;
      full = null;
    };

    const clearFlagTimer = () => {
      if (flagTimer !== null) {
        clearTimeout(flagTimer);
        flagTimer = null;
      }
    };

    /** Drops the pending move of the bot and stops its search. */
    const cancelBot = () => {
      botToken++;
      if (botTimer !== null) {
        clearTimeout(botTimer);
        botTimer = null;
      }
      void bot?.stop().catch(() => undefined);
    };

    const stopAnalysis = () => {
      evalToken++;
      void full?.stop().catch(() => undefined);
    };

    /** Engine failure: the game is interrupted and not recorded (B9). */
    const abort = () => {
      if (get().status !== "playing") {
        return;
      }
      gameToken++;
      cancelBot();
      stopAnalysis();
      clearFlagTimer();
      // The engine state is unknown after a failure: the next game starts
      // new engines.
      disposeEngines();
      const { clock } = get();
      set({
        status: "aborted",
        clock: clock && stopClock(clock, deps.now()),
        botThinking: false,
        hintStep: 0,
      });
    };

    const finish = (end: GameEnd) => {
      const state = get();
      const { game } = state;
      if (state.status !== "playing" || game === null) {
        return;
      }
      cancelBot();
      stopAnalysis();
      clearFlagTimer();
      set({
        status: "over",
        end,
        clock: state.clock && stopClock(state.clock, deps.now()),
        botThinking: false,
        hintStep: 0,
        resultOpen: true,
      });
      deps.playSound("gameEnd");
      // A game without any move is not recorded (decision B18).
      if (state.moves.length === 0) {
        return;
      }
      const id = botGameId(deps.uuid());
      const token = gameToken;
      const record = botGameRecord({
        id,
        tier: game.tier,
        userColor: game.userColor,
        userName: game.userName,
        timeControl: game.timeControl,
        startedAt: game.startedAt,
        moves: state.moves,
        end,
        hintsUsed: state.hintsUsed,
        undosUsed: state.undosUsed,
      });
      deps.games.add(record).then(
        () => {
          if (token === gameToken) {
            set({ savedGameId: id });
          }
        },
        () => undefined,
      );
    };

    const checkFlag = () => {
      flagTimer = null;
      const { status, clock } = get();
      if (status !== "playing" || clock === null) {
        return;
      }
      const flagged = flaggedSide(clock, deps.now());
      if (flagged === null) {
        scheduleFlag();
      } else {
        finish(timeoutEnd(parsePosition(currentFen(get())), flagged));
      }
    };

    /** Ends the game when the running clock reaches zero. */
    const scheduleFlag = () => {
      clearFlagTimer();
      const { clock } = get();
      const left = clock && timeToFlag(clock, deps.now());
      if (left !== null) {
        flagTimer = setTimeout(checkFlag, left);
      }
    };

    /**
     * Evaluates the current position at full strength: progress feeds the
     * bar, the result also gives the hint when the user is to move (B8).
     */
    const analyseCurrent = () => {
      const { game } = get();
      if (full === null || game === null) {
        return;
      }
      const fen = currentFen(get());
      const userTurn = sideToMove(fen) === game.userColor;
      const token = ++evalToken;
      full
        .analyse(fen, { depth: HINT_DEPTH, preempt: true }, (progress) => {
          const score = progress.eval.lines[0]?.score;
          if (token === evalToken && score) {
            set({ evaluation: { fen, score } });
          }
        })
        .then(
          (result) => {
            if (token !== evalToken) {
              return;
            }
            const line = result.lines[0];
            const uci = line?.pv[0];
            set({
              ...(line && { evaluation: { fen, score: line.score } }),
              bestMove: userTurn && uci ? { fen, uci } : null,
            });
          },
          (error: unknown) => {
            if (token === evalToken && !isCancellation(error)) {
              abort();
            }
          },
        );
    };

    /**
     * Searches the bot move, then plays it at the end of the simulated
     * delay or of the search, whichever comes last (B7).
     */
    const runBot = () => {
      const { game } = get();
      if (bot === null || game === null) {
        return;
      }
      const token = ++botToken;
      const started = deps.now();
      const delay = botDelay(deps.random());
      set({ botThinking: true });
      searchBotMove(bot, currentFen(get()), game.tier, deps.random).then(
        (uci) => {
          if (token !== botToken) {
            return;
          }
          const wait = Math.max(0, delay - (deps.now() - started));
          botTimer = setTimeout(() => {
            botTimer = null;
            if (token === botToken) {
              set({ botThinking: false });
              applyMove(uci);
            }
          }, wait);
        },
        (error: unknown) => {
          if (token === botToken && !isCancellation(error)) {
            abort();
          }
        },
      );
    };

    /** Plays a move of the side to move, presses its clock, goes on. */
    const applyMove = (uci: string) => {
      const state = get();
      const { game } = state;
      if (state.status !== "playing" || game === null) {
        return;
      }
      const pos = parsePosition(currentFen(state));
      const mover = pos.turn;
      const now = deps.now();
      if (state.clock && flaggedSide(state.clock, now) === mover) {
        finish(timeoutEnd(pos, mover));
        return;
      }
      try {
        playUci(pos, uci);
      } catch {
        return;
      }
      const increment = timeControlOf(game.timeControl)?.incrementMs ?? 0;
      const clock =
        state.clock && pressClock(state.clock, mover, now, increment);
      if (clock) {
        clockHistory.push(clock);
      }
      const fens = [...state.fens, makeFen(pos.toSetup())];
      set({
        moves: [...state.moves, uci],
        fens,
        clock,
        hintStep: 0,
        bestMove: null,
      });
      deps.playSound(moveSound(currentFen(state), uci));
      const end = positionEnd(fens);
      if (end) {
        finish(end);
        return;
      }
      scheduleFlag();
      analyseCurrent();
      if (pos.turn !== game.userColor) {
        runBot();
      }
    };

    /** Stops everything running for the current game. */
    const stopGame = () => {
      gameToken++;
      cancelBot();
      stopAnalysis();
      clearFlagTimer();
      clockHistory = [];
    };

    return {
      ...INITIAL_DATA,

      async init() {
        const token = ++loadToken;
        let setup = DEFAULT_PLAY_SETUP;
        let userName = INITIAL_DATA.userName;
        try {
          const [saved, usernames] = await Promise.all([
            deps.settings.get("playSetup"),
            deps.loadUsernames(),
          ]);
          setup = { ...DEFAULT_PLAY_SETUP, ...saved };
          // A tier of an older version is not recognized (decision H6).
          if (!isBotTier(setup.tier)) {
            setup = { ...setup, tier: DEFAULT_PLAY_SETUP.tier };
          }
          userName = userPlayerName(usernames);
        } catch {
          // The defaults are used.
        }
        if (token === loadToken && get().status === "loading") {
          set({ status: "setup", setup, userName });
        }
      },

      setSetup(changes) {
        const setup = { ...get().setup, ...changes };
        set({ setup });
        void deps.settings.set("playSetup", setup).catch(() => undefined);
      },

      start() {
        const { status, setup, userName } = get();
        if (status !== "setup") {
          return;
        }
        stopGame();
        const token = gameToken;
        const userColor: Color =
          setup.color === "random"
            ? deps.random() < 0.5
              ? "white"
              : "black"
            : setup.color;
        bot ??= deps.createEngine();
        full ??= deps.createEngine();
        const control = timeControlOf(setup.timeControl);
        // White's clock starts with the game (decision B10).
        const clock =
          control && startClock(newClock(control), "white", deps.now());
        clockHistory = clock ? [clock] : [];
        set({
          ...NO_GAME,
          status: "playing",
          game: {
            tier: setup.tier,
            userColor,
            timeControl: setup.timeControl,
            startedAt: deps.wallClock(),
            userName,
          },
          clock,
        });
        deps.playSound("gameStart");
        bot.setOptions(BOT_ENGINE_OPTIONS).catch(() => {
          if (token === gameToken) {
            abort();
          }
        });
        scheduleFlag();
        analyseCurrent();
        if (userColor === "black") {
          runBot();
        }
      },

      move(uci) {
        const { status, game } = get();
        if (
          status === "playing" &&
          game !== null &&
          sideToMove(currentFen(get())) === game.userColor
        ) {
          applyMove(uci);
        }
      },

      hint() {
        const state = get();
        if (!canHint(state)) {
          return;
        }
        // A hint counts once, on its first click (decision B12).
        set({
          hintStep: nextHintStep(state.hintStep),
          hintsUsed:
            state.hintStep === 0 ? state.hintsUsed + 1 : state.hintsUsed,
        });
      },

      undo() {
        const state = get();
        const { game } = state;
        if (!canUndo(state) || game === null) {
          return;
        }
        const plies = undoPlies(
          sideToMove(currentFen(state)),
          game.userColor,
          state.moves.length,
        );
        cancelBot();
        const length = state.moves.length - plies;
        // The clocks get back their values from before the undone move.
        const restored = clockHistory[length];
        clockHistory = clockHistory.slice(0, length + 1);
        set({
          moves: state.moves.slice(0, length),
          fens: state.fens.slice(0, length + 1),
          clock: restored ? { ...restored, since: deps.now() } : null,
          botThinking: false,
          hintStep: 0,
          bestMove: null,
          undosUsed: state.undosUsed + 1,
        });
        scheduleFlag();
        analyseCurrent();
      },

      resign() {
        const { status, game } = get();
        if (status === "playing" && game !== null) {
          finish(resignationEnd(game.userColor));
        }
      },

      toggleEval() {
        set((state) => ({ evalVisible: !state.evalVisible }));
      },

      flip() {
        set((state) => ({ flipped: !state.flipped }));
      },

      closeResult() {
        set({ resultOpen: false });
      },

      newGame() {
        const { status } = get();
        if (status !== "over" && status !== "aborted") {
          return;
        }
        stopGame();
        set({ ...NO_GAME, status: "setup" });
      },

      release() {
        loadToken++;
        stopGame();
        disposeEngines();
        set(INITIAL_DATA);
      },
    };
  });
}

export type PlayStore = ReturnType<typeof createPlayStore>;

export const playStore = createPlayStore({
  settings: settingsRepo,
  games: gamesRepo,
  loadUsernames: () => loadUsernames(),
  createEngine: () => new EngineClient(connectStockfish),
  now: () => performance.now(),
  wallClock: () => Date.now(),
  random: () => Math.random(),
  uuid: () => crypto.randomUUID(),
  playSound,
});

export function usePlayStore<T>(selector: (state: PlayState) => T): T {
  return useStore(playStore, selector);
}
