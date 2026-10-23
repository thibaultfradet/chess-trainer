// Builds src/domain/openings.data.json from the lichess chess-openings TSV
// files in data/openings/ (docs/ANALYSIS.md §7). Run by hand after updating
// the TSV files: `node scripts/build-openings.mjs`.
//
// Every line is replayed with chessops and every position it goes through is
// indexed by EPD (FEN without move counters, en passant square only if
// legal). The value is the most specific opening name:
// - the opening whose line ends on that position;
// - otherwise, the closest named position before it on the line ("play moves
//   backwards until a named position is found", chess-openings README). When
//   several lines go through the same position, the deepest named position
//   wins, then the first line in file order (docs/ANALYSIS.md, decision A8).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { parseSan } from "chessops/san";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(rootDir, "data", "openings");
const outputFile = join(rootDir, "src", "domain", "openings.data.json");
const FILES = ["a.tsv", "b.tsv", "c.tsv", "d.tsv", "e.tsv"];

function readOpenings() {
  const openings = [];
  for (const file of FILES) {
    const [header, ...rows] = readFileSync(join(dataDir, file), "utf8")
      .split("\n")
      .filter((row) => row.trim() !== "");
    if (header !== "eco\tname\tpgn") {
      throw new Error(`${file}: unexpected header "${header}"`);
    }
    for (const row of rows) {
      const [eco, name, pgn] = row.split("\t");
      if (!eco || !name || !pgn) {
        throw new Error(`${file}: invalid row "${row}"`);
      }
      openings.push({ eco, name, pgn });
    }
  }
  return openings;
}

/** EPDs of the positions after each move of a PGN move list. */
function replay({ name, pgn }) {
  const pos = Chess.default();
  const epds = [];
  for (const token of pgn.split(/\s+/)) {
    if (/^\d+\.$/.test(token)) {
      continue;
    }
    const move = parseSan(pos, token);
    if (!move) {
      throw new Error(`${name}: illegal move "${token}" in "${pgn}"`);
    }
    pos.play(move);
    epds.push(makeFen(pos.toSetup(), { epd: true }));
  }
  return epds;
}

const openings = readOpenings();
const lines = openings.map(replay);

// Exact positions: the opening whose line ends there.
const exact = new Map();
lines.forEach((epds, index) => {
  const last = epds.at(-1);
  if (exact.has(last)) {
    const other = openings[exact.get(last)];
    throw new Error(
      `Two openings end on the same position: "${other.name}" and "${openings[index].name}"`,
    );
  }
  exact.set(last, index);
});

// Intermediate positions: closest named position before them on the line.
const intermediate = new Map(); // epd -> { index, depth }
for (const epds of lines) {
  let named;
  epds.forEach((epd, ply) => {
    if (exact.has(epd)) {
      named = { index: exact.get(epd), depth: ply };
      return;
    }
    if (!named) {
      throw new Error(`No named position before ${epd}`);
    }
    const current = intermediate.get(epd);
    if (!current || named.depth > current.depth) {
      intermediate.set(epd, named);
    }
  });
}

const positions = [
  ...[...exact].map(([epd, index]) => [epd, index]),
  ...[...intermediate].map(([epd, { index }]) => [epd, index]),
].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

// One entry per line keeps the diffs of future updates readable.
const json = [
  "{",
  `"openings": [`,
  openings.map(({ eco, name }) => JSON.stringify([eco, name])).join(",\n"),
  "],",
  `"positions": [`,
  positions.map((entry) => JSON.stringify(entry)).join(",\n"),
  "]",
  "}",
  "",
].join("\n");
writeFileSync(outputFile, json);
console.log(
  `build-openings: ${openings.length} openings, ${positions.length} positions -> src/domain/openings.data.json`,
);
