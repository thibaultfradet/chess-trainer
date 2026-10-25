import {
  db as defaultDb,
  type ChessTrainerDb,
  type EvaluationRecord,
} from "./schema.ts";

/**
 * FEN under which an evaluation is cached: the full move number (6th field)
 * is dropped, as it does not change the evaluation; the half-move clock
 * (5th field) is kept, as it does through the fifty-move rule.
 */
export function evaluationKeyFen(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 5).join(" ");
}

export function createEvaluationsRepo(db: ChessTrainerDb) {
  return {
    /**
     * Deepest stored evaluation of a position searched at `depth` or
     * deeper, undefined if there is none. Its `fen` is the one asked for.
     */
    async findAtLeast(
      fen: string,
      depth: number,
    ): Promise<EvaluationRecord | undefined> {
      const key = evaluationKeyFen(fen);
      const record = await db.evaluations
        .where("[fen+depth]")
        .between([key, depth], [key, Infinity], true, true)
        .last();
      return record && { ...record, fen };
    },

    async put(evaluation: EvaluationRecord): Promise<void> {
      await db.evaluations.put({
        ...evaluation,
        fen: evaluationKeyFen(evaluation.fen),
      });
    },
  };
}

export type EvaluationsRepo = ReturnType<typeof createEvaluationsRepo>;

export const evaluationsRepo = createEvaluationsRepo(defaultDb);
