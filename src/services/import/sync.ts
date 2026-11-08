// Chess.com and Lichess import over a period, or incremental update since
// the last successful import of the same platform and username.
import { db as defaultDb, type ChessTrainerDb } from "../db/schema.ts";
import { createSettingsRepo } from "../db/settingsRepo.ts";
import type {
  ApiImportOptions,
  ApiImportResult,
  ApiPlatform,
} from "./apiImport.ts";
import { importChesscomGames } from "./chesscom.ts";
import { importLichessGames } from "./lichess.ts";
import { loadUsernames, saveUsernames } from "./usernames.ts";

export const IMPORT_PERIODS = ["1m", "3m", "12m", "all"] as const;

export type ImportPeriod = (typeof IMPORT_PERIODS)[number];

export const DEFAULT_IMPORT_PERIOD: ImportPeriod = "3m";

const PERIOD_MONTHS: Record<ImportPeriod, number | null> = {
  "1m": 1,
  "3m": 3,
  "12m": 12,
  all: null,
};

/**
 * Start of a period ending at `now`: same day and time `n` calendar months
 * earlier (local time), clamped to the last day of a shorter month. Null for
 * the whole history.
 */
export function periodStart(period: ImportPeriod, now: number): number | null {
  const months = PERIOD_MONTHS[period];
  if (months === null) {
    return null;
  }
  const date = new Date(now);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() - months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  date.setDate(Math.min(day, lastDay.getDate()));
  return date.getTime();
}

export function syncKey(platform: ApiPlatform, username: string): string {
  return `${platform}:${username.trim().toLowerCase()}`;
}

/** Start of the last successful import of this username, null if none. */
export async function lastSyncOf(
  platform: ApiPlatform,
  username: string,
  db: ChessTrainerDb = defaultDb,
): Promise<number | null> {
  const syncs = await createSettingsRepo(db).get("apiSyncs");
  return syncs?.[syncKey(platform, username)] ?? null;
}

async function recordSync(
  platform: ApiPlatform,
  username: string,
  startedAt: number,
  db: ChessTrainerDb,
): Promise<void> {
  const settings = createSettingsRepo(db);
  await db.transaction("rw", db.settings, async () => {
    const syncs = (await settings.get("apiSyncs")) ?? {};
    await settings.set("apiSyncs", {
      ...syncs,
      [syncKey(platform, username)]: startedAt,
    });
  });
}

export type SyncMode =
  | { kind: "period"; period: ImportPeriod }
  /**
   * Games started from `UPDATE_MARGIN_MS` before the last successful import
   * (see `lastSyncOf`).
   */
  | { kind: "update" };

/**
 * An update goes back 24 h before the last import, to catch the games that
 * were in progress then (docs/UI.md decision I2).
 */
export const UPDATE_MARGIN_MS = 24 * 60 * 60 * 1000;

async function updateStart(
  platform: ApiPlatform,
  username: string,
  db: ChessTrainerDb,
): Promise<number | null> {
  const last = await lastSyncOf(platform, username, db);
  return last === null ? null : last - UPDATE_MARGIN_MS;
}

export interface SyncOptions extends Omit<ApiImportOptions, "since"> {
  platform: ApiPlatform;
  mode: SyncMode;
  /** Current time, ms since epoch. */
  now?: () => number;
}

/**
 * Saves the imported username in « Mes pseudos » when the field of the
 * platform is empty, never replacing a saved one (docs/UI.md decision I3).
 */
export async function rememberUsername(
  platform: ApiPlatform,
  username: string,
  db: ChessTrainerDb = defaultDb,
): Promise<void> {
  const usernames = await loadUsernames(db);
  if (usernames[platform].trim() === "" && username.trim() !== "") {
    await saveUsernames({ ...usernames, [platform]: username }, db);
  }
}

const IMPORTERS: Record<
  ApiPlatform,
  (options: ApiImportOptions) => Promise<ApiImportResult>
> = {
  chesscom: importChesscomGames,
  lichess: importLichessGames,
};

/**
 * Imports the games of a username and, when the import completes, records
 * its start as the last successful import. An update without a previous
 * import covers the whole history. The username is remembered (see
 * `rememberUsername`) once the platform has found it, before any game is
 * stored, so that the user color of the games is known; an unknown, failed
 * or cancelled username is not (docs/UI.md decision I13).
 */
export async function syncGames(
  options: SyncOptions,
): Promise<ApiImportResult> {
  const { platform, mode, now = Date.now, ...rest } = options;
  const db = options.db ?? defaultDb;
  const startedAt = now();
  const since =
    mode.kind === "period"
      ? periodStart(mode.period, startedAt)
      : await updateStart(platform, options.username, db);
  const result = await IMPORTERS[platform]({
    ...rest,
    since,
    db,
    onUserFound: () => rememberUsername(platform, options.username, db),
  });
  if (result.end.kind === "done") {
    await recordSync(platform, options.username, startedAt, db);
  }
  return result;
}
