// Targets of the bot tiers (docs/BOT.md §1, decisions H5, H7 and H8): how
// Lichess players of each rating play, measured with the app's own
// classification (thresholds of docs/ANALYSIS.md §3, Lichess accuracy).
//
// Source: the Lichess open database, https://database.lichess.org/. The
// targets of docs/BOT.md come from the first 400 MB of
// https://database.lichess.org/standard/lichess_db_standard_rated_2026-09.pgn.zst
// (1 229 984 games, 124 674 with the server analysis):
//
//   curl -r 0-399999999 -o part.pgn.zst <url>
//   zstd -dc part.pgn.zst 2>/dev/null | pnpm exec tsx scripts/lichess-targets.ts
//
// Method:
// - only the games with the server analysis (`[%eval]` comments), Rapid and
//   Classical (time estimated as Lichess does: base + 40 × increment), not
//   abandoned, with at least 20 plies;
// - each game goes through `classifyGame`, with the server evaluations as
//   single engine lines (no best move nor second line: Brilliant and Excellent
//   are not detected, which changes neither the accuracy nor the counters);
//   the initial position gets the evaluation after the first move;
// - each player is put in the tier of their own rating, ± 100;
// - accuracy: mean of the game accuracies; counters: total per 40 non-forced
//   moves of the player, book moves included.
// The measure behind docs/BOT.md kept at most 7 200 players per tier and time
// control (run in 6 parallel parts); this script keeps them all: same values
// within 0.2 point (accuracy 73.4 instead of 73.2 at ≈ 1200, 79.5 instead of
// 79.7 at ≈ 1800, counters within 0.03).
// The ≈ 400 target is not measured: the Lichess rating floor flattens the
// data, so docs/BOT.md extends the slope from ≈ 600 to ≈ 1000 (H8).
import { createInterface } from "node:readline";
import { INITIAL_FEN, makeFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { classifyGame } from "../src/domain/classify.ts";
import { parsePosition, toStandardUci } from "../src/domain/position.ts";
import type {
  Classification,
  PositionEval,
  Score,
} from "../src/domain/types.ts";

const SPEEDS = new Set(["rapid", "classical"]);
const MIN_PLIES = 20;
const TIERS = [400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200];
const REPORTED: Classification[] = ["inaccuracy", "mistake", "blunder", "miss"];

/** Speed of a Lichess time control, "180+2" style. */
function speedOf(timeControl: string): string {
  const match = /^(\d+)\+(\d+)$/.exec(timeControl);
  if (!match) {
    return "correspondence";
  }
  const seconds = Number(match[1]) + 40 * Number(match[2]);
  if (seconds < 30) return "ultraBullet";
  if (seconds < 180) return "bullet";
  if (seconds < 480) return "blitz";
  if (seconds < 1500) return "rapid";
  return "classical";
}

/** `[%eval 0.17]` or `[%eval #-3]`, from White's point of view. */
function parseEval(comment: string): Score | null {
  const match = /%eval ([^\s\]]+)/.exec(comment);
  if (!match) {
    return null;
  }
  const text = match[1]!;
  if (text.startsWith("#")) {
    const value = Number(text.slice(1));
    return value === 0 || !Number.isFinite(value)
      ? null
      : { kind: "mate", value };
  }
  const value = Number(text);
  return Number.isFinite(value)
    ? { kind: "cp", value: Math.round(value * 100) }
    : null;
}

/** SAN moves of a movetext line, with the comment following each move. */
function parseMovetext(text: string): { san: string; comment: string }[] {
  const moves: { san: string; comment: string }[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c === "{") {
      const end = text.indexOf("}", i);
      const last = moves.at(-1);
      if (last) last.comment = text.slice(i + 1, end);
      i = end + 1;
    } else if (/\s/.test(c)) {
      i++;
    } else {
      let j = i;
      while (j < text.length && !/[\s{]/.test(text[j]!)) j++;
      const token = text.slice(i, j);
      i = j;
      if (!/^\d+\.+$/.test(token) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) {
        moves.push({ san: token.replace(/[?!]+$/, ""), comment: "" });
      }
    }
  }
  return moves;
}

interface Totals {
  players: number;
  accuracy: number;
  moves: number;
  counts: Partial<Record<Classification, number>>;
}

const totals = new Map<number, Totals>();

/** Tier of a rating: within ± 100 of the tier, lower bound included. */
function tierOf(rating: number): number | undefined {
  return TIERS.find((tier) => rating >= tier - 100 && rating < tier + 100);
}

function processGame(headers: Map<string, string>, movetext: string): void {
  if (!SPEEDS.has(speedOf(headers.get("TimeControl") ?? "-"))) return;
  const termination = headers.get("Termination");
  if (termination === "Abandoned" || termination === "Rules infraction") return;
  const moves = parseMovetext(movetext);
  if (moves.length < MIN_PLIES) return;

  const pos = parsePosition(INITIAL_FEN);
  const ucis: string[] = [];
  const evals: PositionEval[] = [];
  const line = (score: Score) => ({ multipv: 1, depth: 1, score, pv: [] });
  const first = parseEval(moves[0]!.comment);
  if (!first) return;
  evals.push({ fen: INITIAL_FEN, depth: 1, lines: [line(first)] });
  for (const { san, comment } of moves) {
    const move = parseSan(pos, san);
    if (!move || !("from" in move)) return;
    ucis.push(toStandardUci(pos, move));
    pos.play(move);
    const fen = makeFen(pos.toSetup());
    const score = parseEval(comment);
    if (score) {
      evals.push({ fen, depth: 1, lines: [line(score)] });
    } else if (pos.isCheckmate() || pos.isStalemate()) {
      evals.push({ fen, depth: 1, lines: [] });
    } else {
      return;
    }
  }
  const result = classifyGame({ initialFen: INITIAL_FEN, moves: ucis, evals });
  for (const color of ["white", "black"] as const) {
    const rating = Number(
      headers.get(color === "white" ? "WhiteElo" : "BlackElo"),
    );
    const tier = tierOf(rating);
    const player = result.players[color];
    if (tier === undefined || player.accuracy === null) continue;
    const t = totals.get(tier) ?? {
      players: 0,
      accuracy: 0,
      moves: 0,
      counts: {},
    };
    t.players += 1;
    t.accuracy += player.accuracy;
    t.moves += result.moves.filter(
      (m) => m.color === color && m.classification !== "forced",
    ).length;
    for (const c of REPORTED) {
      t.counts[c] = (t.counts[c] ?? 0) + player.counts[c];
    }
    totals.set(tier, t);
  }
}

let headers = new Map<string, string>();
for await (const text of createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})) {
  if (text.startsWith("[")) {
    const match = /^\[(\w+) "(.*)"\]$/.exec(text);
    if (match) headers.set(match[1]!, match[2]!);
  } else if (text.startsWith("1.")) {
    if (text.includes("%eval")) {
      try {
        processGame(headers, text);
      } catch {
        // Unreadable game: skipped.
      }
    }
    headers = new Map();
  }
}

console.log(
  "| Tier | Accuracy | Inaccuracies/40 | Mistakes/40 | Blunders/40 | Misses/40 | Players |",
);
console.log("|---|---|---|---|---|---|---|");
for (const tier of TIERS) {
  const t = totals.get(tier);
  if (!t) continue;
  const per40 = (c: Classification) =>
    (((t.counts[c] ?? 0) / t.moves) * 40).toFixed(2);
  console.log(
    `| ${tier} | ${(t.accuracy / t.players).toFixed(1)} | ${REPORTED.map(per40).join(" | ")} | ${t.players} |`,
  );
}
