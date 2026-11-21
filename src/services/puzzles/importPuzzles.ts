// Copy of public/puzzles/ into IndexedDB (docs/PUZZLES.md §3), at the first
// visit of the puzzles page and whenever the files change (new `version` in
// index.json). The attempts are kept. The version is saved last: an import
// cut short is started again from the beginning.
import {
  decodePuzzle,
  parsePuzzleIndex,
  PUZZLE_FOLDER,
  PUZZLE_INDEX_FILE,
} from "../../domain/puzzles/dataset.ts";
import type { PuzzlesRepo } from "../db/puzzlesRepo.ts";
import type { SettingsRepo } from "../db/settingsRepo.ts";

/** Puzzles written per IndexedDB transaction. */
export const IMPORT_CHUNK = 5_000;

export interface ImportPuzzlesDeps {
  /** JSON of a file of public/puzzles/, by name. */
  fetchJson(name: string, version?: string): Promise<unknown>;
  puzzles: Pick<PuzzlesRepo, "clear" | "bulkPut" | "count">;
  settings: Pick<SettingsRepo, "get" | "set">;
}

export type ImportProgress = (done: number, total: number) => void;

/**
 * Makes sure IndexedDB holds the puzzles of index.json. Resolves without
 * reading the files when they are already there.
 */
export async function ensurePuzzles(
  deps: ImportPuzzlesDeps,
  onProgress: ImportProgress,
): Promise<void> {
  const index = parsePuzzleIndex(await deps.fetchJson(PUZZLE_INDEX_FILE));
  const stored = await deps.settings.get("puzzleDataset");
  if (
    stored === index.version &&
    (await deps.puzzles.count()) === index.count
  ) {
    return;
  }
  await deps.puzzles.clear();
  let done = 0;
  onProgress(done, index.count);
  for (const file of index.files) {
    const entries = await deps.fetchJson(file.name, index.version);
    if (!Array.isArray(entries) || entries.length !== file.count) {
      throw new Error(`${file.name}: ${file.count} puzzles expected`);
    }
    const puzzles = entries.map(decodePuzzle);
    for (let start = 0; start < puzzles.length; start += IMPORT_CHUNK) {
      const chunk = puzzles.slice(start, start + IMPORT_CHUNK);
      await deps.puzzles.bulkPut(chunk);
      done += chunk.length;
      onProgress(done, index.count);
    }
  }
  await deps.settings.set("puzzleDataset", index.version);
}

/**
 * Reads a file of public/puzzles/. index.json is always revalidated; the
 * puzzle files carry the version, so a new version is never served from
 * the cache.
 */
export async function fetchPuzzleFile(
  name: string,
  version?: string,
): Promise<unknown> {
  const url = `${import.meta.env.BASE_URL}${PUZZLE_FOLDER}/${name}`;
  const response = await fetch(
    version === undefined ? url : `${url}?v=${encodeURIComponent(version)}`,
    { cache: version === undefined ? "no-cache" : "default" },
  );
  if (!response.ok) {
    throw new Error(`${name}: HTTP ${response.status}`);
  }
  return response.json();
}
