// Manual PGN import: splitting, parsing (chessops) and metadata extraction.
import { isNormal, type Position } from "chessops";
import { makeFen } from "chessops/fen";
import {
  PgnParser,
  startingPosition,
  type Game,
  type PgnError,
  type PgnNodeData,
} from "chessops/pgn";
import { makeSanAndPlay, parseSan } from "chessops/san";
import { toStandardUci } from "../../domain/position.ts";
import type {
  GameRecord,
  GameResult,
  Platform,
  PlayerColor,
  TimeClass,
} from "../db/schema.ts";
import { userColorOf } from "./usernames.ts";

const BOM = "\uFEFF";
const HEADER_LINE = /^\s*\[\s*[A-Za-z0-9][A-Za-z0-9_+#=:-]*\s+"/;

/**
 * Splits a text containing several games into one raw PGN per game.
 * A game ends at a blank line or a header line following its movetext,
 * outside comments (same rule as the chessops parser, plus the header
 * fallback for files without blank lines between games).
 */
export function splitPgn(text: string): string[] {
  const lines = text.replace(BOM, "").split(/\r\n?|\n/);
  const games: string[] = [];
  let current: string[] = [];
  let hasMoves = false;
  let inComment = false;

  const flush = () => {
    const chunk = current.join("\n").trim();
    if (chunk !== "") {
      games.push(chunk);
    }
    current = [];
    hasMoves = false;
  };

  for (const line of lines) {
    if (!inComment) {
      if (line.startsWith("%")) {
        // Escape line: ignored, as in the PGN standard.
        continue;
      }
      const blank = line.trim() === "";
      if (hasMoves && (blank || HEADER_LINE.test(line))) {
        flush();
      }
      if (blank) {
        current.push(line);
        continue;
      }
      if (HEADER_LINE.test(line)) {
        current.push(line);
        continue;
      }
      hasMoves = true;
    }
    current.push(line);
    inComment = updateCommentState(line, inComment);
  }
  flush();
  return games;
}

/** Whether a `{…}` comment is still open at the end of `line`. */
function updateCommentState(line: string, inComment: boolean): boolean {
  let open = inComment;
  for (const char of line) {
    if (open) {
      if (char === "}") {
        open = false;
      }
    } else if (char === "{") {
      open = true;
    } else if (char === ";") {
      // Rest-of-line comment: braces after it do not count.
      break;
    }
  }
  return open;
}

const CORRESPONDENCE = "-";
const BULLET_LIMIT = 3 * 60;
const BLITZ_LIMIT = 10 * 60;
const RAPID_LIMIT = 30 * 60;
/** Estimated game duration = base + 40 × increment, as on Lichess. */
const ESTIMATED_MOVES = 40;

/**
 * Time class of a PGN `TimeControl` header (`base[+increment]`, seconds).
 * `-` or a value containing `/` is correspondence. Null when absent or not
 * recognised.
 */
export function timeClassOf(timeControl: string | undefined): TimeClass | null {
  const value = timeControl?.trim();
  if (value === undefined || value === "") {
    return null;
  }
  if (value === CORRESPONDENCE || value.includes("/")) {
    return "correspondence";
  }
  const match = /^(\d+)(?:\+(\d+))?$/.exec(value);
  if (!match) {
    return null;
  }
  const base = Number(match[1]);
  const increment = Number(match[2] ?? 0);
  const estimate = base + ESTIMATED_MOVES * increment;
  if (estimate < BULLET_LIMIT) {
    return "bullet";
  }
  if (estimate < BLITZ_LIMIT) {
    return "blitz";
  }
  if (estimate < RAPID_LIMIT) {
    return "rapid";
  }
  return "classical";
}

/** Platform a game comes from, deduced from its `Site` header. */
export function platformOf(site: string | undefined): Platform {
  const value = site?.toLowerCase() ?? "";
  if (value.includes("chess.com")) {
    return "chesscom";
  }
  if (value.includes("lichess.org")) {
    return "lichess";
  }
  return "pgn";
}

/** Elo of a header value, null when absent or not a positive integer. */
export function parseElo(value: string | undefined): number | null {
  const trimmed = value?.trim() ?? "";
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const elo = Number(trimmed);
  return elo > 0 ? elo : null;
}

const RESULTS: readonly GameResult[] = ["1-0", "0-1", "1/2-1/2", "*"];

export function parseResult(value: string | undefined): GameResult {
  const trimmed = value?.trim();
  return RESULTS.find((result) => result === trimmed) ?? "*";
}

/**
 * Timestamp (ms, UTC midnight) of a PGN date `YYYY.MM.DD`. Null when the
 * date is absent, partial (`??`) or invalid.
 */
export function parsePgnDate(value: string | undefined): number | null {
  const match = /^(\d{4})[.-](\d{2})[.-](\d{2})$/.exec(value?.trim() ?? "");
  if (!match) {
    return null;
  }
  const [year, month, day] = [match[1], match[2], match[3]].map(Number) as [
    number,
    number,
    number,
  ];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return time;
}

/** Offset (ms) of a PGN time `HH:MM:SS`, null when absent or invalid. */
export function parsePgnTime(value: string | undefined): number | null {
  const match = /^(\d{2}):(\d{2}):(\d{2})$/.exec(value?.trim() ?? "");
  if (!match) {
    return null;
  }
  const [hours, minutes, seconds] = [match[1], match[2], match[3]].map(
    Number,
  ) as [number, number, number];
  if (hours > 23 || minutes > 59 || seconds > 59) {
    return null;
  }
  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

/**
 * Start of a game, ms since epoch: `UTCDate` + `UTCTime` when `UTCDate` is
 * complete (Chess.com, Lichess), otherwise `Date` at UTC midnight.
 */
export function playedAtOf(
  headers: ReadonlyMap<string, string>,
): number | null {
  const utcDate = parsePgnDate(headers.get("UTCDate"));
  if (utcDate !== null) {
    return utcDate + (parsePgnTime(headers.get("UTCTime")) ?? 0);
  }
  return parsePgnDate(headers.get("Date"));
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export interface GameIdInput {
  /** Mainline moves in SAN, as regenerated by chessops. */
  sanMoves: readonly string[];
  white: string;
  black: string;
  date: string;
  result: string;
}

/**
 * Id of a manually imported game: `pgn:` + SHA-256 of the normalized
 * movetext (mainline SAN, without comments, variations or annotations) and
 * of the White, Black, Date and Result headers.
 */
export async function pgnGameId(input: GameIdInput): Promise<string> {
  const content = [
    input.white,
    input.black,
    input.date,
    input.result,
    input.sanMoves.join(" "),
  ].join("\n");
  return `pgn:${await sha256Hex(content)}`;
}

export type PgnErrorReason =
  | { kind: "syntax" }
  | { kind: "invalidPosition" }
  | { kind: "unsupportedVariant"; variant: string }
  | { kind: "noMoves" }
  /**
   * `ply`: 0-based index of the move in the mainline; `moveNumber` and
   * `color`: its full move number and side, for display.
   */
  | {
      kind: "illegalMove";
      ply: number;
      moveNumber: number;
      color: PlayerColor;
      san: string;
    };

export interface PgnImportError {
  /** 1-based position of the game in the imported text. */
  index: number;
  white: string;
  black: string;
  reason: PgnErrorReason;
}

export interface PgnImportResult {
  games: GameRecord[];
  errors: PgnImportError[];
}

/**
 * `Variant` header values of standard chess. Others, including Chess960
 * (which chessops parses with the standard rules), are not supported.
 */
const STANDARD_VARIANTS = new Set([
  "standard",
  "chess",
  "from position",
  "classical",
  "normal",
]);

function isStandardVariant(variant: string | undefined): boolean {
  return (
    variant === undefined || STANDARD_VARIANTS.has(variant.trim().toLowerCase())
  );
}

type ParsedGame =
  | { ok: true; game: Game<PgnNodeData>; sanMoves: string[] }
  | { ok: false; game: Game<PgnNodeData>; reason: PgnErrorReason };

function parseSingleGame(raw: string): ParsedGame | null {
  const parsed: { game: Game<PgnNodeData>; error: PgnError | undefined }[] = [];
  new PgnParser((game, error) => parsed.push({ game, error })).parse(raw);
  const first = parsed[0];
  if (!first) {
    return null;
  }
  const { game, error } = first;
  if (error) {
    return { ok: false, game, reason: { kind: "syntax" } };
  }
  const start = startingPosition(game.headers);
  if (start.isErr) {
    const variant = game.headers.get("Variant");
    return {
      ok: false,
      game,
      reason:
        start.error.message === "ERR_VARIANT" && variant !== undefined
          ? { kind: "unsupportedVariant", variant }
          : { kind: "invalidPosition" },
    };
  }
  const pos: Position = start.value;
  const variant = game.headers.get("Variant");
  if (pos.rules !== "chess" || !isStandardVariant(variant)) {
    return {
      ok: false,
      game,
      reason: { kind: "unsupportedVariant", variant: variant ?? pos.rules },
    };
  }
  const sanMoves: string[] = [];
  for (const node of game.moves.mainline()) {
    const move = parseSan(pos, node.san);
    if (!move) {
      return {
        ok: false,
        game,
        reason: {
          kind: "illegalMove",
          ply: sanMoves.length,
          moveNumber: pos.fullmoves,
          color: pos.turn,
          san: node.san,
        },
      };
    }
    sanMoves.push(makeSanAndPlay(pos, move));
  }
  if (sanMoves.length === 0) {
    return { ok: false, game, reason: { kind: "noMoves" } };
  }
  return { ok: true, game, sanMoves };
}

/** Platform and id imposed on a game, for the Chess.com and Lichess APIs. */
export interface GameSource {
  platform: Platform;
  /** Null when the API gives none: hash of the game, as for a manual import. */
  id: string | null;
}

export type GameParseResult =
  | { ok: true; game: GameRecord }
  | { ok: false; white: string; black: string; reason: PgnErrorReason };

/**
 * Parses the raw PGN of a single game. Without `source`, the platform comes
 * from the `Site` header and the id is the hash of the game (`pgnGameId`).
 * Null for a text without any game.
 */
export async function parseGame(
  raw: string,
  usernames: readonly string[],
  source?: GameSource,
): Promise<GameParseResult | null> {
  const parsed = parseSingleGame(raw);
  if (!parsed) {
    return null;
  }
  const { headers } = parsed.game;
  const white = headers.get("White") ?? "?";
  const black = headers.get("Black") ?? "?";
  if (!parsed.ok) {
    return { ok: false, white, black, reason: parsed.reason };
  }
  const date = headers.get("Date") ?? "????.??.??";
  const result = headers.get("Result") ?? "*";
  const timeControl = headers.get("TimeControl")?.trim() || null;
  return {
    ok: true,
    game: {
      id:
        source?.id ??
        (await pgnGameId({
          sanMoves: parsed.sanMoves,
          white,
          black,
          date,
          result,
        })),
      platform: source?.platform ?? platformOf(headers.get("Site")),
      white,
      black,
      whiteElo: parseElo(headers.get("WhiteElo")),
      blackElo: parseElo(headers.get("BlackElo")),
      result: parseResult(result),
      playedAt: playedAtOf(headers),
      timeControl: timeControl === "?" ? null : timeControl,
      timeClass: timeClassOf(timeControl ?? undefined),
      userColor: userColorOf(white, black, usernames),
      pgn: raw,
    },
  };
}

/**
 * Parses every game of a PGN text. Games that cannot be parsed are reported
 * in `errors` without blocking the others.
 */
export async function importPgn(
  text: string,
  usernames: readonly string[],
): Promise<PgnImportResult> {
  const games: GameRecord[] = [];
  const errors: PgnImportError[] = [];
  const chunks = splitPgn(text);

  for (const [i, raw] of chunks.entries()) {
    const parsed = await parseGame(raw, usernames);
    if (!parsed) {
      continue;
    }
    if (parsed.ok) {
      games.push(parsed.game);
    } else {
      const { white, black, reason } = parsed;
      errors.push({ index: i + 1, white, black, reason });
    }
  }
  return { games, errors };
}

export interface Mainline {
  /** FEN of the initial position. */
  initialFen: string;
  /** Mainline moves, standard UCI (castling written `e1g1`). */
  moves: string[];
  /** The same moves in SAN, as regenerated by chessops. */
  sanMoves: string[];
}

/**
 * Mainline of a stored game, as needed by the analysis. Throws if the PGN
 * cannot be read, which import prevents.
 */
export function readMainline(pgn: string): Mainline {
  const parsed = parseSingleGame(pgn);
  if (!parsed?.ok) {
    throw new Error("Unreadable game PGN");
  }
  const pos = startingPosition(parsed.game.headers).unwrap();
  const initialFen = makeFen(pos.toSetup());
  const moves = parsed.sanMoves.map((san) => {
    const move = parseSan(pos, san);
    if (!move || !isNormal(move)) {
      throw new Error(`Illegal move in game PGN: ${san}`);
    }
    const uci = toStandardUci(pos, move);
    pos.play(move);
    return uci;
  });
  return { initialFen, moves, sanMoves: parsed.sanMoves };
}
