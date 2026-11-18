// Builds public/puzzles/ from the lichess puzzle database (docs/PUZZLES.md
// §1). Run by hand after downloading a new export of
// https://database.lichess.org/lichess_db_puzzle.csv.zst:
//
//   pnpm exec tsx scripts/build-puzzles.ts [path/to/lichess_db_puzzle.csv.zst]
//
// The default path is data/puzzles/lichess_db_puzzle.csv.zst (not versioned).
// First pass: every line is parsed, filtered and checked with chessops (legal
// position and moves); the selection keeps PUZZLE_TOTAL puzzles. Second
// pass: the kept puzzles are written, one file per rating band, sorted by
// id, one puzzle per line so that the diffs of a later update stay readable.
import { createHash } from "node:crypto";
import {
  createReadStream,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { compose } from "node:stream";
import { fileURLToPath } from "node:url";
import {
  encodePuzzle,
  PUZZLE_BANDS,
  PUZZLE_FOLDER,
  PUZZLE_INDEX_FILE,
  puzzleBand,
  puzzleFileName,
  type PuzzleEntry,
  type PuzzleIndex,
} from "../src/domain/puzzles/dataset.ts";
import { PUZZLE_THEMES } from "../src/domain/puzzles/themes.ts";
import {
  candidateOf,
  isPlayablePuzzle,
  LICHESS_CSV_HEADER,
  parseLichessRow,
  PUZZLE_TOTAL,
  selectPuzzles,
  THEME_MINIMUM,
  type Candidate,
} from "./puzzleSelection.ts";
import { ZstdFramesDecompress } from "./zstdFrames.ts";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const inputFile =
  process.argv[2] ??
  join(rootDir, "data", "puzzles", "lichess_db_puzzle.csv.zst");
const outputDir = join(rootDir, "public", PUZZLE_FOLDER);

/** Calls `onRow` with each puzzle line of the archive and its index. */
async function readRows(onRow: (line: string, index: number) => void) {
  const lines = createInterface({
    // compose() passes the errors of every step to the reader.
    input: compose(createReadStream(inputFile), new ZstdFramesDecompress()),
    crlfDelay: Infinity,
  });
  let index = -1;
  for await (const line of lines) {
    if (index === -1) {
      if (line !== LICHESS_CSV_HEADER) {
        throw new Error(`Unexpected header: ${line}`);
      }
    } else if (line !== "") {
      onRow(line, index);
    }
    index++;
  }
  return index;
}

function progress(label: string, count: number) {
  if (count % 500_000 === 0) {
    console.log(`  ${label}: ${count} lines`);
  }
}

console.log(`build-puzzles: ${inputFile}`);

// First pass: candidates.
const candidates: Candidate[] = [];
let unplayable = 0;
const rows = await readRows((line, index) => {
  progress("read", index);
  const row = parseLichessRow(line);
  const candidate = candidateOf(row, index);
  if (candidate === null) {
    return;
  }
  if (!isPlayablePuzzle(row.puzzle)) {
    unplayable++;
    return;
  }
  candidates.push(candidate);
});
console.log(
  `  ${rows} puzzles, ${candidates.length} candidates, ${unplayable} unplayable dropped`,
);

const selected = selectPuzzles(candidates, {
  total: PUZZLE_TOTAL,
  themeMinimum: THEME_MINIMUM,
});

// Second pass: the kept puzzles, by band.
const entries = new Map<number, PuzzleEntry[]>(
  PUZZLE_BANDS.map((band) => [band, []]),
);
const themeCounts = new Map<string, number>();
await readRows((line, index) => {
  progress("write", index);
  if (!selected.has(index)) {
    return;
  }
  const { puzzle } = parseLichessRow(line);
  const band = puzzleBand(puzzle.rating);
  if (band === null) {
    throw new Error(`Puzzle ${puzzle.id} out of the kept ratings`);
  }
  entries.get(band)?.push(encodePuzzle(puzzle));
  for (const theme of puzzle.themes) {
    themeCounts.set(theme, (themeCounts.get(theme) ?? 0) + 1);
  }
});

mkdirSync(outputDir, { recursive: true });
for (const file of readdirSync(outputDir)) {
  if (file === PUZZLE_INDEX_FILE || /^puzzles-\d{4}\.json$/.test(file)) {
    rmSync(join(outputDir, file));
  }
}
const hash = createHash("sha256");
const index: PuzzleIndex = { version: "", count: 0, files: [] };
for (const [band, list] of entries) {
  if (list.length === 0) {
    continue;
  }
  const name = puzzleFileName(band);
  const content = `[\n${list.map((entry) => JSON.stringify(entry)).join(",\n")}\n]\n`;
  writeFileSync(join(outputDir, name), content);
  hash.update(name).update(content);
  index.files.push({ name, band, count: list.length });
  index.count += list.length;
  console.log(`  ${name}: ${list.length} puzzles`);
}
index.version = hash.digest("hex").slice(0, 16);
writeFileSync(
  join(outputDir, PUZZLE_INDEX_FILE),
  `${JSON.stringify(index, null, 2)}\n`,
);

const rarest = PUZZLE_THEMES.map(
  (theme) => [theme, themeCounts.get(theme) ?? 0] as const,
)
  .sort((a, b) => a[1] - b[1])
  .slice(0, 8)
  .map(([theme, count]) => `${theme} ${count}`)
  .join(", ");
console.log(`  rarest themes: ${rarest}`);
console.log(
  `build-puzzles: ${index.count} puzzles, version ${index.version} -> public/${PUZZLE_FOLDER}/`,
);
