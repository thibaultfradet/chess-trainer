// IndexedDB schema (Dexie), see docs/ARCHITECTURE.md "Schéma IndexedDB".
import Dexie, { type EntityTable, type Table } from "dexie";
import type { GameClassification } from "../../domain/classify.ts";
import type { TimeControlId } from "../../domain/play/clock.ts";
import type { BotTier } from "../../domain/play/tiers.ts";
import type { Puzzle } from "../../domain/puzzles/dataset.ts";
import type { Glicko2Rating } from "../../domain/puzzles/rating.ts";
import type { PuzzleDifficulty } from "../../domain/puzzles/selection.ts";
import type { PuzzleTheme } from "../../domain/puzzles/themes.ts";
import type { PositionEval } from "../../domain/types.ts";

export const DB_NAME = "chess-trainer";

/** `bot`: a game played against the bot on the play page. */
export type Platform = "pgn" | "chesscom" | "lichess" | "bot";

export const TIME_CLASSES = [
  "bullet",
  "blitz",
  "rapid",
  "classical",
  "correspondence",
] as const;

export type TimeClass = (typeof TIME_CLASSES)[number];

/** PGN result token. `*` means unknown or game in progress. */
export type GameResult = "1-0" | "0-1" | "1/2-1/2" | "*";

export type PlayerColor = "white" | "black";

export interface GameRecord {
  /**
   * `platform:sourceId` for API imports, `pgn:<sha-256>` for manual imports,
   * `bot:<uuid>` for games against the bot.
   */
  id: string;
  platform: Platform;
  white: string;
  black: string;
  whiteElo: number | null;
  blackElo: number | null;
  result: GameResult;
  /** Start of the game, ms since epoch (UTC), null when unknown. */
  playedAt: number | null;
  /** Raw `TimeControl` header, null when absent or unknown. */
  timeControl: string | null;
  timeClass: TimeClass | null;
  /** Color played by the user, null when no username matches. */
  userColor: PlayerColor | null;
  pgn: string;
  /** Hints asked by the user, games against the bot only. */
  hintsUsed?: number;
  /** Moves taken back by the user, games against the bot only. */
  undosUsed?: number;
}

/**
 * Raw MultiPV lines of the engine for a position at a given depth. Stored
 * with `fen` without its full move number (see `evaluationKeyFen`).
 */
export type EvaluationRecord = PositionEval;

export interface AnalysisRecord extends GameClassification {
  gameId: string;
  depth: number;
}

export interface CoachTextRecord {
  gameId: string;
  ply: number;
  model: string;
  text: string;
}

/** A lichess puzzle of public/puzzles/ (docs/PUZZLES.md §3). */
export type PuzzleRecord = Puzzle;

/** Why a puzzle counts as failed (decision PB3). */
export type PuzzleFailure = "mistake" | "hint" | "solution";

/**
 * One rated attempt at a puzzle (docs/PUZZLES.md §3), written once its
 * outcome is known: at the first mistake, hint or « Voir la solution », or
 * when the puzzle is solved. Replays are not recorded (decision PB5).
 */
export interface PuzzleAttemptRecord {
  /** Auto-incremented. */
  id?: number;
  puzzleId: string;
  /** Ms since epoch. */
  playedAt: number;
  success: boolean;
  /** Null for a success. */
  failure: PuzzleFailure | null;
  /** Rating of the puzzle, and its themes, for the history. */
  puzzleRating: number;
  themes: PuzzleTheme[];
  ratingBefore: Glicko2Rating;
  ratingAfter: Glicko2Rating;
}

/** Typed user settings, one entry per key. */
export interface SettingsMap {
  usernames: Usernames;
  /** Engine depth of the game analysis (docs/ANALYSIS.md §8). */
  analysisDepth: number;
  /** Last game opened on the analysis page (docs/UI.md decision R1). */
  lastOpenedGameId: string;
  /**
   * Start of the last successful Chess.com or Lichess import, ms since
   * epoch, by `platform:username` (lowercase username).
   */
  apiSyncs: Record<string, number>;
  /** Last choices before a game against the bot (docs/UI.md §6). */
  playSetup: PlaySetup;
  /** Ollama model of the coach (docs/COACH.md §6). */
  coachModel: string;
  /** Move sounds on or off (docs/UI.md decision F2). */
  soundEnabled: boolean;
  /** Puzzle rating of the user (docs/PUZZLES.md §2). */
  puzzleRating: Glicko2Rating;
  /** Difficulty of the puzzles (decision PB1). */
  puzzleDifficulty: PuzzleDifficulty;
  /** Theme trained, null for a mix of every theme. */
  puzzleTheme: PuzzleTheme | null;
  /** `version` of public/puzzles/index.json once fully imported. */
  puzzleDataset: string;
}

/** Color chosen before a game against the bot. */
export type PlayColorChoice = PlayerColor | "random";

export interface PlaySetup {
  tier: BotTier;
  color: PlayColorChoice;
  timeControl: TimeControlId;
}

export interface Usernames {
  chesscom: string;
  lichess: string;
}

export type SettingKey = keyof SettingsMap;

export interface SettingRecord<K extends SettingKey = SettingKey> {
  key: K;
  value: SettingsMap[K];
}

export class ChessTrainerDb extends Dexie {
  declare games: EntityTable<GameRecord, "id">;
  declare evaluations: Table<EvaluationRecord, [string, number]>;
  declare analyses: Table<AnalysisRecord, [string, number, number]>;
  declare coachTexts: Table<CoachTextRecord, [string, number, string]>;
  declare settings: EntityTable<SettingRecord, "key">;
  declare puzzles: EntityTable<PuzzleRecord, "id">;
  declare puzzleAttempts: EntityTable<PuzzleAttemptRecord, "id">;

  constructor(name: string = DB_NAME) {
    super(name);
    this.version(1).stores({
      games: "id, platform, timeClass, result, playedAt, userColor",
      evaluations: "[fen+depth]",
      analyses: "[gameId+depth+algoVersion], gameId",
      coachTexts: "[gameId+ply+model]",
      settings: "key",
    });
    // Puzzles page (docs/PUZZLES.md §3).
    this.version(2).stores({
      puzzles: "id, rating, *themes",
      puzzleAttempts: "++id, puzzleId, playedAt",
    });
  }
}

export const db = new ChessTrainerDb();
