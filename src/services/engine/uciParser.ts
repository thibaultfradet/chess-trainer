// Pure parsing of the UCI lines printed by Stockfish.
// Protocol: https://backscattering.de/chess/uci/
import type { Score } from "../../domain/types.ts";

/** Side to move of the searched position, as in a FEN. */
export type Turn = "w" | "b";

/**
 * Bound of a score that failed outside the aspiration window, from White's
 * point of view: `lower` means the true score is at least `score`.
 */
export type ScoreBound = "lower" | "upper";

export interface UciInfo {
  depth?: number;
  seldepth?: number;
  /** 1-based rank of the line; 1 when the engine does not print it. */
  multipv: number;
  /**
   * Score from White's point of view. Absent when the engine prints no
   * score, or prints `mate 0` (the side to move is checkmated: the position
   * is resolved from the rules).
   */
  score?: Score;
  bound?: ScoreBound;
  nodes?: number;
  nps?: number;
  /** Search time in milliseconds. */
  time?: number;
  hashfull?: number;
  /** Principal variation, UCI moves; empty when absent. */
  pv: string[];
}

export interface UciOption {
  name: string;
  type: string;
  default?: string;
  min?: number;
  max?: number;
}

export type UciMessage =
  | { type: "id"; field: string; value: string }
  | { type: "option"; option: UciOption }
  | { type: "uciok" }
  | { type: "readyok" }
  | { type: "info"; info: UciInfo }
  | { type: "infoString"; text: string }
  /** `move` is null when there is no legal move (`bestmove (none)`). */
  | { type: "bestmove"; move: string | null; ponder: string | null }
  | { type: "unknown"; line: string };

/**
 * Parses one line printed by the engine. `turn` is the side to move of the
 * searched position: Stockfish gives scores from its point of view, they are
 * converted to White's point of view.
 */
export function parseUciLine(line: string, turn: Turn): UciMessage {
  const trimmed = line.trim();
  const tokens = trimmed.split(/\s+/);
  switch (tokens[0]) {
    case "uciok":
      return { type: "uciok" };
    case "readyok":
      return { type: "readyok" };
    case "id":
      return parseId(trimmed, tokens);
    case "option":
      return parseOption(trimmed, tokens);
    case "bestmove":
      return parseBestMove(tokens);
    case "info":
      if (tokens[1] === "string") {
        return {
          type: "infoString",
          text: trimmed.replace(/^info\s+string\s?/, ""),
        };
      }
      return { type: "info", info: parseInfo(tokens, turn) };
    default:
      return { type: "unknown", line: trimmed };
  }
}

function parseId(line: string, tokens: string[]): UciMessage {
  const field = tokens[1];
  if (field === undefined) {
    return { type: "unknown", line };
  }
  const value = line.replace(/^id\s+\S+\s?/, "");
  return { type: "id", field, value };
}

const OPTION_KEYWORDS = new Set(["type", "default", "min", "max", "var"]);

/** `option name <name> type <type> [default <x>] [min <x>] [max <x>] [var <x>]*` */
function parseOption(line: string, tokens: string[]): UciMessage {
  if (tokens[1] !== "name") {
    return { type: "unknown", line };
  }
  // The name may contain spaces: it runs up to the `type` keyword.
  const typeIndex = tokens.indexOf("type", 2);
  if (typeIndex < 0) {
    return { type: "unknown", line };
  }
  const option: UciOption = {
    name: tokens.slice(2, typeIndex).join(" "),
    type: tokens[typeIndex + 1] ?? "",
  };
  let i = typeIndex + 2;
  while (i < tokens.length) {
    const key = tokens[i];
    let end = i + 1;
    while (end < tokens.length && !OPTION_KEYWORDS.has(tokens[end] ?? "")) {
      end++;
    }
    const value = tokens.slice(i + 1, end).join(" ");
    if (key === "default") {
      // An empty string default is printed as `<empty>` by Stockfish.
      option.default = value === "<empty>" ? "" : value;
    } else if (key === "min") {
      option.min = Number(value);
    } else if (key === "max") {
      option.max = Number(value);
    }
    i = end;
  }
  return { type: "option", option };
}

function parseBestMove(tokens: string[]): UciMessage {
  const move = tokens[1];
  const ponderIndex = tokens.indexOf("ponder", 2);
  const ponder = ponderIndex >= 0 ? tokens[ponderIndex + 1] : undefined;
  return {
    type: "bestmove",
    move: move === undefined || move === "(none)" ? null : move,
    ponder: ponder ?? null,
  };
}

const INTEGER_FIELDS = {
  depth: "depth",
  seldepth: "seldepth",
  multipv: "multipv",
  nodes: "nodes",
  nps: "nps",
  time: "time",
  hashfull: "hashfull",
} as const;

function parseInfo(tokens: string[], turn: Turn): UciInfo {
  const info: UciInfo = { multipv: 1, pv: [] };
  // Sign that converts a side-to-move score to White's point of view.
  const sign = turn === "w" ? 1 : -1;
  let i = 1;
  while (i < tokens.length) {
    const key = tokens[i] ?? "";
    if (key in INTEGER_FIELDS) {
      const value = Number(tokens[i + 1]);
      if (Number.isFinite(value)) {
        info[INTEGER_FIELDS[key as keyof typeof INTEGER_FIELDS]] = value;
      }
      i += 2;
    } else if (key === "score") {
      const kind = tokens[i + 1];
      const value = Number(tokens[i + 2]);
      i += 3;
      if ((kind === "cp" || kind === "mate") && Number.isFinite(value)) {
        if (!(kind === "mate" && value === 0)) {
          info.score = { kind, value: sign * value || 0 };
        }
      }
      const bound = tokens[i];
      if (bound === "lowerbound" || bound === "upperbound") {
        const lowerForMover = bound === "lowerbound";
        // Negating a score swaps its bounds.
        info.bound = lowerForMover === (sign === 1) ? "lower" : "upper";
        i++;
      }
    } else if (key === "pv") {
      // `pv` is always the last field of an info line.
      info.pv = tokens.slice(i + 1);
      break;
    } else if (key === "wdl") {
      i += 4;
    } else {
      // Unused field with a single value (currmove, currmovenumber, tbhits…).
      i += 2;
    }
  }
  return info;
}
