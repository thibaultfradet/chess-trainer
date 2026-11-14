// Calibration of the bot tiers (docs/BOT.md §1, decisions H4, H10 and H15):
// the bot of a tier plays N games against itself, then the games are analysed
// with the app's domain (`classifyGame`) and compared to the targets.
//
//   pnpm exec tsx scripts/calibrate-bots.ts --tier 1000 [--games 40]
//     [--depth 14] [--engines 8] [--threads 1] [--seed 1]
//     [--p 0.63,0.14,0.09,0.07,0.07] [--record]
//
// `--p` tries other probabilities (best, good, inaccuracy, mistake, blunder)
// than those of `HUMAN_TIER_PROBABILITIES`. `--record` adds the report to
// `probes` in scripts/calibration-results.json, adds it up with the recorded
// parts of the same tier and probabilities (other seeds, H25), and keeps the
// sum as the result of the tier when it has 40 games or more and meets the
// targets (tolerances of H26); it then prints the checks of all the tiers
// (tolerance and order). The engine is the same WASM build as the app, run by
// Node.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { INITIAL_FEN, makeFen } from "chessops/fen";
import {
  classifyGame,
  countLegalMoves,
  type GameClassification,
} from "../src/domain/classify.ts";
import { positionEnd } from "../src/domain/play/gameEnd.ts";
import {
  bestWinPercent,
  candidatesFromEval,
  checkProbabilities,
  MOVE_QUALITIES,
  pickHumanMove,
  seededRandom,
  type QualityProbabilities,
} from "../src/domain/play/humanMove.ts";
import {
  candidateSearch,
  HUMAN_TIER_ELOS,
  BOT_ENGINE_OPTIONS,
  candidateMultiPv,
  HUMAN_TIER_PROBABILITIES,
  type HumanTierElo,
} from "../src/domain/play/tiers.ts";
import { parsePosition, playUci } from "../src/domain/position.ts";
import type { Classification, PositionEval } from "../src/domain/types.ts";
import {
  EngineClient,
  type ConnectEngine,
} from "../src/services/engine/EngineClient.ts";

/** Targets of docs/BOT.md §1: accuracy and counters per 40 moves. */
export const TARGETS: Record<
  HumanTierElo,
  {
    accuracy: number;
    inaccuracy: number;
    mistake: number;
    blunder: number;
    miss: number;
  }
> = {
  400: {
    accuracy: 61.9,
    inaccuracy: 3.8,
    mistake: 2.3,
    blunder: 3.3,
    miss: 1.1,
  },
  600: {
    accuracy: 64.8,
    inaccuracy: 3.8,
    mistake: 2.3,
    blunder: 3.0,
    miss: 1.0,
  },
  800: {
    accuracy: 66.9,
    inaccuracy: 3.7,
    mistake: 2.3,
    blunder: 2.8,
    miss: 0.9,
  },
  1000: {
    accuracy: 70.6,
    inaccuracy: 3.6,
    mistake: 2.2,
    blunder: 2.3,
    miss: 0.8,
  },
  1200: {
    accuracy: 73.2,
    inaccuracy: 3.7,
    mistake: 2.2,
    blunder: 2.1,
    miss: 0.7,
  },
  1400: {
    accuracy: 75.5,
    inaccuracy: 3.6,
    mistake: 2.1,
    blunder: 1.8,
    miss: 0.6,
  },
  1600: {
    accuracy: 77.5,
    inaccuracy: 3.6,
    mistake: 2.0,
    blunder: 1.6,
    miss: 0.5,
  },
  1800: {
    accuracy: 79.7,
    inaccuracy: 3.5,
    mistake: 1.9,
    blunder: 1.4,
    miss: 0.5,
  },
  2000: {
    accuracy: 81.7,
    inaccuracy: 3.3,
    mistake: 1.7,
    blunder: 1.2,
    miss: 0.4,
  },
  2200: {
    accuracy: 84.1,
    inaccuracy: 3.0,
    mistake: 1.5,
    blunder: 1.0,
    miss: 0.3,
  },
};

/** Blocking tolerances (decisions H9 and H26). */
export function accuracyTolerance(elo: HumanTierElo): number {
  return elo >= 1400 ? 1.5 : 3;
}
export const BLUNDER_TOLERANCE = 0.5;

/** Safety cap: a longer game stops there and is analysed as it stands. */
const MAX_PLIES = 400;

const REPORTED = ["inaccuracy", "mistake", "blunder", "miss"] as const;

const { values: args } = parseArgs({
  options: {
    tier: { type: "string" },
    games: { type: "string", default: "40" },
    depth: { type: "string", default: "14" },
    engines: { type: "string", default: "8" },
    threads: { type: "string", default: "1" },
    record: { type: "boolean", default: false },
    seed: { type: "string", default: "1" },
    p: { type: "string" },
  },
});

const elo = Number(args.tier?.replace(/^elo/, "")) as HumanTierElo;
if (!HUMAN_TIER_ELOS.includes(elo)) {
  throw new Error(`--tier must be one of ${HUMAN_TIER_ELOS.join(", ")}`);
}
const gameCount = Number(args.games);
const depth = Number(args.depth);
const engineCount = Number(args.engines);
/** Options of each engine: one thread is enough at a fixed depth (H15). */
const engineOptions = { Threads: Number(args.threads), Hash: 128 };
const seed = Number(args.seed);
const probabilities: QualityProbabilities = args.p
  ? (Object.fromEntries(
      args.p.split(",").map((v, i) => [MOVE_QUALITIES[i], Number(v)]),
    ) as unknown as QualityProbabilities)
  : HUMAN_TIER_PROBABILITIES[elo];
checkProbabilities(probabilities);
const search = candidateSearch(elo);

/** Stockfish in a Node child process, speaking UCI over stdin and stdout. */
const connectNode: ConnectEngine = ({ onLine, onError }) => {
  const path = createRequire(import.meta.url)("stockfish").findEngine(
    "full",
  ) as string;
  const child = spawn(process.execPath, [path], { stdio: "pipe" });
  createInterface({ input: child.stdout }).on("line", (line) => {
    if (line.trim() !== "") onLine(line);
  });
  child.on("error", onError);
  child.on("exit", (code) => {
    if (code !== null && code !== 0) {
      onError(new Error(`Stockfish exited with code ${code}`));
    }
  });
  return {
    send: (command) => child.stdin.write(`${command}\n`),
    terminate: () => child.kill(),
  };
};

interface PlayedGame {
  moves: string[];
  fens: string[];
  result: string;
  capped: boolean;
}

/** One game of the bot against itself. */
async function playGame(
  engine: EngineClient,
  random: () => number,
): Promise<PlayedGame> {
  const pos = parsePosition(INITIAL_FEN);
  const moves: string[] = [];
  const fens = [INITIAL_FEN];
  for (;;) {
    const end = positionEnd(fens);
    if (end) {
      const result =
        end.winner === null
          ? "1/2-1/2"
          : end.winner === "white"
            ? "1-0"
            : "0-1";
      return { moves, fens, result, capped: false };
    }
    if (moves.length >= MAX_PLIES) {
      return { moves, fens, result: "*", capped: true };
    }
    const fen = fens.at(-1)!;
    const multiPv = candidateMultiPv(search, countLegalMoves(pos));
    const positionEval = await engine.analyse(fen, {
      depth: search.depth,
      multiPv,
    });
    const { uci } = pickHumanMove(
      candidatesFromEval(positionEval),
      probabilities,
      random,
      bestWinPercent(positionEval),
    );
    playUci(pos, uci);
    moves.push(uci);
    fens.push(makeFen(pos.toSetup()));
  }
}

/** Analysis as in the app: MultiPV 2, rules for checkmate and stalemate. */
async function analyseGame(
  engine: EngineClient,
  game: PlayedGame,
): Promise<GameClassification> {
  const evals: PositionEval[] = [];
  for (const fen of game.fens) {
    const pos = parsePosition(fen);
    evals.push(
      pos.isCheckmate() || pos.isStalemate()
        ? { fen, depth, lines: [] }
        : await engine.analyse(fen, { depth, multiPv: 2 }),
    );
  }
  return classifyGame({ initialFen: INITIAL_FEN, moves: game.moves, evals });
}

interface Side {
  accuracy: number;
  moves: number;
  counts: Record<Classification, number>;
}

const started = Date.now();
const sides: Side[] = [];
const results: Record<string, number> = {};
let plies = 0;
let capped = 0;
let next = 0;

async function worker(): Promise<void> {
  const engine = new EngineClient(connectNode, engineOptions);
  try {
    await engine.setOptions(BOT_ENGINE_OPTIONS);
    for (let index = next++; index < gameCount; index = next++) {
      const game = await playGame(engine, seededRandom(seed * 100_003 + index));
      const classification = await analyseGame(engine, game);
      for (const color of ["white", "black"] as const) {
        const player = classification.players[color];
        if (player.accuracy === null) continue;
        sides.push({
          accuracy: player.accuracy,
          moves: classification.moves.filter(
            (m) => m.color === color && m.classification !== "forced",
          ).length,
          counts: player.counts,
        });
      }
      results[game.result] = (results[game.result] ?? 0) + 1;
      plies += game.moves.length;
      capped += game.capped ? 1 : 0;
      process.stderr.write(
        `game ${index + 1}/${gameCount}: ${game.moves.length} plies, ${game.result}, ${((Date.now() - started) / 1000).toFixed(0)} s\n`,
      );
    }
  } finally {
    engine.dispose();
  }
}

await Promise.all(Array.from({ length: engineCount }, () => worker()));

/** Sums of a measure: measures of the same tier and probabilities add up. */
interface Totals {
  games: number;
  sides: number;
  accuracy: number;
  moves: number;
  counts: Record<(typeof REPORTED)[number], number>;
  results: Record<string, number>;
  plies: number;
  capped: number;
}

const totals: Totals = {
  games: gameCount,
  sides: sides.length,
  accuracy: sides.reduce((sum, side) => sum + side.accuracy, 0),
  moves: sides.reduce((sum, side) => sum + side.moves, 0),
  counts: Object.fromEntries(
    REPORTED.map((c) => [c, sides.reduce((sum, s) => sum + s.counts[c], 0)]),
  ) as Totals["counts"],
  results,
  plies,
  capped,
};

/** Report of a measure, compared to the targets of the tier. */
function summarize(t: Totals, seeds: number[], seconds: number) {
  const target = TARGETS[elo];
  const measured = {
    accuracy: round(t.accuracy / t.sides),
    ...Object.fromEntries(
      REPORTED.map((c) => [c, round((t.counts[c] / t.moves) * 40)]),
    ),
  } as Record<"accuracy" | (typeof REPORTED)[number], number>;
  return {
    tier: `elo${elo}`,
    probabilities,
    search,
    games: t.games,
    depth,
    seeds,
    measured,
    target,
    gap: {
      accuracy: round(measured.accuracy - target.accuracy),
      blunder: round(measured.blunder - target.blunder),
    },
    pass:
      Math.abs(measured.accuracy - target.accuracy) <= accuracyTolerance(elo) &&
      Math.abs(measured.blunder - target.blunder) <= BLUNDER_TOLERANCE,
    results: t.results,
    meanPlies: round(t.plies / t.games),
    cappedGames: t.capped,
    seconds,
    totals: t,
  };
}

type Report = ReturnType<typeof summarize>;

const report = summarize(
  totals,
  [seed],
  Math.round((Date.now() - started) / 1000),
);
console.log(JSON.stringify(report, null, 2));

if (args.record) {
  const file = new URL("./calibration-results.json", import.meta.url);
  const saved = (
    existsSync(file)
      ? JSON.parse(readFileSync(file, "utf8"))
      : { tiers: {}, probes: [] }
  ) as { tiers: Record<string, unknown>; probes: Report[] };
  saved.probes.push(report);
  // Parts of one measure: same tier and probabilities, other seeds (H25).
  const parts = saved.probes.filter(
    (probe) =>
      probe.tier === report.tier &&
      probe.totals !== undefined &&
      JSON.stringify(probe.probabilities) === JSON.stringify(probabilities),
  );
  const merged = summarize(
    parts.map((part) => part.totals).reduce(addTotals),
    parts.flatMap((part) => part.seeds),
    parts.reduce((sum, part) => sum + part.seconds, 0),
  );
  if (parts.length > 1) {
    console.log(`Merged with ${parts.length - 1} other part(s):`);
    console.log(JSON.stringify({ ...merged, totals: undefined }, null, 2));
  }
  if (merged.pass && merged.games >= 40) {
    saved.tiers[merged.tier] = merged;
  }
  writeFileSync(file, `${JSON.stringify(saved, null, 2)}\n`);
  printOrder(saved.tiers as Record<string, Report>);
}

/**
 * Checks of the recorded tiers (H26): each one within its tolerance, accuracy
 * strictly increasing and blunders decreasing or equal from tier to tier.
 */
function printOrder(tiers: Record<string, Report>): void {
  let previous: Report | undefined;
  for (const tierElo of HUMAN_TIER_ELOS) {
    const tier = tiers[`elo${tierElo}`];
    if (!tier) {
      console.log(`elo${tierElo}: not calibrated`);
      continue;
    }
    const { accuracy, blunder } = tier.measured;
    const target = TARGETS[tierElo];
    const within =
      Math.abs(accuracy - target.accuracy) <= accuracyTolerance(tierElo) &&
      Math.abs(blunder - target.blunder) <= BLUNDER_TOLERANCE;
    const ordered =
      !previous ||
      (accuracy > previous.measured.accuracy &&
        blunder <= previous.measured.blunder);
    console.log(
      `elo${tierElo}: ${accuracy} %, ${blunder} blunders, ${tier.games} games` +
        `${within ? "" : ", OUT OF TOLERANCE"}${ordered ? "" : ", OUT OF ORDER"}`,
    );
    previous = tier;
  }
}

function addTotals(a: Totals, b: Totals): Totals {
  const results = { ...a.results };
  for (const [result, count] of Object.entries(b.results)) {
    results[result] = (results[result] ?? 0) + count;
  }
  return {
    games: a.games + b.games,
    sides: a.sides + b.sides,
    accuracy: a.accuracy + b.accuracy,
    moves: a.moves + b.moves,
    counts: Object.fromEntries(
      REPORTED.map((c) => [c, a.counts[c] + b.counts[c]]),
    ) as Totals["counts"],
    results,
    plies: a.plies + b.plies,
    capped: a.capped + b.capped,
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
