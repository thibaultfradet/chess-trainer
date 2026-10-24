import {
  db as defaultDb,
  type ChessTrainerDb,
  type GameRecord,
  type GameResult,
  type Platform,
  type PlayerColor,
  type TimeClass,
} from "./schema.ts";

export interface GameFilters {
  platform?: Platform;
  timeClass?: TimeClass;
  result?: GameResult;
  userColor?: PlayerColor;
  /** Inclusive lower bound on `playedAt`, ms since epoch. */
  from?: number;
  /** Inclusive upper bound on `playedAt`, ms since epoch. */
  to?: number;
}

export interface BulkAddResult {
  added: number;
  duplicates: number;
}

/** Most recent first, games without a date last. */
function byDateDesc(a: GameRecord, b: GameRecord): number {
  if (a.playedAt === b.playedAt) {
    return 0;
  }
  if (a.playedAt === null) {
    return 1;
  }
  if (b.playedAt === null) {
    return -1;
  }
  return b.playedAt - a.playedAt;
}

function matches(game: GameRecord, filters: GameFilters): boolean {
  if (filters.platform !== undefined && game.platform !== filters.platform) {
    return false;
  }
  if (filters.timeClass !== undefined && game.timeClass !== filters.timeClass) {
    return false;
  }
  if (filters.result !== undefined && game.result !== filters.result) {
    return false;
  }
  if (filters.userColor !== undefined && game.userColor !== filters.userColor) {
    return false;
  }
  if (filters.from !== undefined || filters.to !== undefined) {
    if (game.playedAt === null) {
      return false;
    }
    if (filters.from !== undefined && game.playedAt < filters.from) {
      return false;
    }
    if (filters.to !== undefined && game.playedAt > filters.to) {
      return false;
    }
  }
  return true;
}

export function createGamesRepo(db: ChessTrainerDb) {
  return {
    /** Adds a game. Returns false, without writing, if the id exists. */
    async add(game: GameRecord): Promise<boolean> {
      return db.transaction("rw", db.games, async () => {
        if ((await db.games.get(game.id)) !== undefined) {
          return false;
        }
        await db.games.add(game);
        return true;
      });
    },

    /**
     * Adds games, ignoring those whose id already exists in the database or
     * earlier in the same batch.
     */
    async bulkAdd(games: readonly GameRecord[]): Promise<BulkAddResult> {
      return db.transaction("rw", db.games, async () => {
        const existing = await db.games.bulkGet(games.map((g) => g.id));
        const seen = new Set<string>();
        const fresh: GameRecord[] = [];
        games.forEach((game, i) => {
          if (existing[i] === undefined && !seen.has(game.id)) {
            fresh.push(game);
          }
          seen.add(game.id);
        });
        await db.games.bulkAdd(fresh);
        return { added: fresh.length, duplicates: games.length - fresh.length };
      });
    },

    async get(id: string): Promise<GameRecord | undefined> {
      return db.games.get(id);
    },

    /** Games matching every given filter, most recent first. */
    async list(filters: GameFilters = {}): Promise<GameRecord[]> {
      const games = await db.games
        .filter((game) => matches(game, filters))
        .toArray();
      return games.sort(byDateDesc);
    },

    /** Sets the user color of every stored game. */
    async updateUserColors(
      colorOf: (game: GameRecord) => PlayerColor | null,
    ): Promise<void> {
      await db.games.toCollection().modify((game) => {
        game.userColor = colorOf(game);
      });
    },

    async delete(id: string): Promise<void> {
      await db.games.delete(id);
    },
  };
}

export type GamesRepo = ReturnType<typeof createGamesRepo>;

export const gamesRepo = createGamesRepo(defaultDb);
