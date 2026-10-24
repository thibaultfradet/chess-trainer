import {
  db as defaultDb,
  type ChessTrainerDb,
  type SettingKey,
  type SettingRecord,
  type SettingsMap,
} from "./schema.ts";

export function createSettingsRepo(db: ChessTrainerDb) {
  return {
    /** Value of a setting, undefined if it was never saved. */
    async get<K extends SettingKey>(
      key: K,
    ): Promise<SettingsMap[K] | undefined> {
      const record = (await db.settings.get(key)) as
        | SettingRecord<K>
        | undefined;
      return record?.value;
    },

    async set<K extends SettingKey>(
      key: K,
      value: SettingsMap[K],
    ): Promise<void> {
      const record: SettingRecord<K> = { key, value };
      await db.settings.put(record);
    },
  };
}

export type SettingsRepo = ReturnType<typeof createSettingsRepo>;

export const settingsRepo = createSettingsRepo(defaultDb);
