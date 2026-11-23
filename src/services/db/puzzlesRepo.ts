import type { PuzzleTheme } from "../../domain/puzzles/themes.ts";
import {
  db as defaultDb,
  type ChessTrainerDb,
  type PuzzleAttemptRecord,
  type PuzzleRecord,
} from "./schema.ts";

/** Puzzles of public/puzzles/, copied into IndexedDB (docs/PUZZLES.md §3). */
export function createPuzzlesRepo(db: ChessTrainerDb) {
  return {
    async count(): Promise<number> {
      return db.puzzles.count();
    },

    async clear(): Promise<void> {
      await db.puzzles.clear();
    },

    async bulkPut(puzzles: readonly PuzzleRecord[]): Promise<void> {
      await db.puzzles.bulkPut([...puzzles]);
    },

    async get(id: string): Promise<PuzzleRecord | undefined> {
      return db.puzzles.get(id);
    },

    /** Ids of the puzzles rated from `min` to `max`, both included. */
    async idsInRange(min: number, max: number): Promise<string[]> {
      return db.puzzles
        .where("rating")
        .between(min, max, true, true)
        .primaryKeys();
    },

    /** Puzzles rated from `min` to `max`, both included. */
    async inRange(min: number, max: number): Promise<PuzzleRecord[]> {
      return db.puzzles.where("rating").between(min, max, true, true).toArray();
    },

    async countWithTheme(theme: PuzzleTheme): Promise<number> {
      return db.puzzles.where("themes").equals(theme).count();
    },

    async withTheme(theme: PuzzleTheme): Promise<PuzzleRecord[]> {
      return db.puzzles.where("themes").equals(theme).toArray();
    },
  };
}

export type PuzzlesRepo = ReturnType<typeof createPuzzlesRepo>;

export const puzzlesRepo = createPuzzlesRepo(defaultDb);

/** Rated attempts at the puzzles (docs/PUZZLES.md §3). */
export function createPuzzleAttemptsRepo(db: ChessTrainerDb) {
  return {
    async add(attempt: Omit<PuzzleAttemptRecord, "id">): Promise<void> {
      await db.puzzleAttempts.add(attempt as PuzzleAttemptRecord);
    },

    /** Every attempt, oldest first. */
    async all(): Promise<PuzzleAttemptRecord[]> {
      return db.puzzleAttempts.orderBy("playedAt").toArray();
    },

    /** Ids of the puzzles already attempted. */
    async attemptedPuzzleIds(): Promise<Set<string>> {
      const ids = await db.puzzleAttempts.orderBy("puzzleId").uniqueKeys();
      return new Set(ids.map(String));
    },
  };
}

export type PuzzleAttemptsRepo = ReturnType<typeof createPuzzleAttemptsRepo>;

export const puzzleAttemptsRepo = createPuzzleAttemptsRepo(defaultDb);
