import {
  db as defaultDb,
  type ChessTrainerDb,
  type EvaluationRecord,
} from "./schema.ts";

export function createEvaluationsRepo(db: ChessTrainerDb) {
  return {
    /**
     * Deepest stored evaluation of a FEN searched at `depth` or deeper,
     * undefined if there is none.
     */
    async findAtLeast(
      fen: string,
      depth: number,
    ): Promise<EvaluationRecord | undefined> {
      return db.evaluations
        .where("[fen+depth]")
        .between([fen, depth], [fen, Infinity], true, true)
        .last();
    },

    async put(evaluation: EvaluationRecord): Promise<void> {
      await db.evaluations.put(evaluation);
    },
  };
}

export type EvaluationsRepo = ReturnType<typeof createEvaluationsRepo>;

export const evaluationsRepo = createEvaluationsRepo(defaultDb);
