import {
  db as defaultDb,
  type AnalysisRecord,
  type ChessTrainerDb,
} from "./schema.ts";

export function createAnalysesRepo(db: ChessTrainerDb) {
  return {
    /** Analysis of a game at a depth with a classification algorithm version. */
    async get(
      gameId: string,
      depth: number,
      algoVersion: number,
    ): Promise<AnalysisRecord | undefined> {
      return db.analyses.get([gameId, depth, algoVersion]);
    },

    async put(analysis: AnalysisRecord): Promise<void> {
      await db.analyses.put(analysis);
    },
  };
}

export type AnalysesRepo = ReturnType<typeof createAnalysesRepo>;

export const analysesRepo = createAnalysesRepo(defaultDb);
