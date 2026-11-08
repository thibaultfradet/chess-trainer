import type { ByColor } from "chessops";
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

    /**
     * Accuracy of each player in the analyses at a depth with an algorithm
     * version, by game id.
     */
    async accuracies(
      depth: number,
      algoVersion: number,
    ): Promise<Map<string, ByColor<number | null>>> {
      const accuracies = new Map<string, ByColor<number | null>>();
      await db.analyses
        .filter(
          (analysis) =>
            analysis.depth === depth && analysis.algoVersion === algoVersion,
        )
        .each((analysis) => {
          accuracies.set(analysis.gameId, {
            white: analysis.players.white.accuracy,
            black: analysis.players.black.accuracy,
          });
        });
      return accuracies;
    },

    async put(analysis: AnalysisRecord): Promise<void> {
      await db.analyses.put(analysis);
    },
  };
}

export type AnalysesRepo = ReturnType<typeof createAnalysesRepo>;

export const analysesRepo = createAnalysesRepo(defaultDb);
