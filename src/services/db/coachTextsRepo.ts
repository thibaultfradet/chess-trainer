import {
  db as defaultDb,
  type ChessTrainerDb,
  type CoachTextRecord,
} from "./schema.ts";

export function createCoachTextsRepo(db: ChessTrainerDb) {
  return {
    /**
     * Explanation of the move leading to position `ply` of a game, written
     * by `model`; undefined if it was never generated.
     */
    async get(
      gameId: string,
      ply: number,
      model: string,
    ): Promise<string | undefined> {
      return (await db.coachTexts.get([gameId, ply, model]))?.text;
    },

    async put(record: CoachTextRecord): Promise<void> {
      await db.coachTexts.put(record);
    },
  };
}

export type CoachTextsRepo = ReturnType<typeof createCoachTextsRepo>;

export const coachTextsRepo = createCoachTextsRepo(defaultDb);
