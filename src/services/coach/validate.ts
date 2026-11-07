// Validation of the coach's answer, docs/COACH.md §4 and decisions C20 to
// C23: every token that looks like a move, in French or English notation,
// must come from the facts. Same rules for the game summary (decision C31).
import type { MoveFacts } from "../../domain/facts.ts";
import type { GameFacts } from "../../domain/gameFacts.ts";

const PIECE = "[KQRBNDTFC]";
const SQUARE = "[a-h][1-8]";
const PROMOTION = `(?:=?${PIECE})?`;

/**
 * A move in French or English algebraic notation, alone between letters
 * and digits: castling, piece moves (`Cf3`, `Nbd2`, `Dxe5+`), pawn moves
 * (`e4`, `exd5`, `e8=D`). A square alone reads as a pawn move.
 */
const MOVE_TOKEN = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:[O0]-[O0](?:-[O0])?|${PIECE}[a-h]?[1-8]?x?${SQUARE}${PROMOTION}|[a-h](?:x${SQUARE}|[1-8])${PROMOTION})[+#]?(?![\p{L}\p{N}])`,
  "gu",
);

const BARE_SQUARE = /^[a-h][1-8]$/;
const ANY_SQUARE = /[a-h][1-8]/g;

/** Tokens of a text that look like moves, in order. */
export function moveTokens(text: string): string[] {
  return [...text.matchAll(MOVE_TOKEN)].map((match) => match[0]);
}

/** A move without check, mate, promotion sign or annotation; `0-0` is `O-O`. */
export function normalizeMove(token: string): string {
  return token.replace(/[+#=!?]/g, "").replace(/0/g, "O");
}

/** What an answer may cite: the moves of the facts and their squares. */
export interface AllowedTokens {
  moves: ReadonlySet<string>;
  squares: ReadonlySet<string>;
}

/** Moves and every square written in the facts (decision C21). */
function tokensOf(moves: readonly string[], facts: object): AllowedTokens {
  return {
    moves: new Set(moves.map(normalizeMove)),
    squares: new Set(JSON.stringify(facts).match(ANY_SQUARE) ?? []),
  };
}

/**
 * Moves of the facts (played, best, best line, reply, threat) and every
 * square written in them (decisions C20, C21).
 */
export function allowedTokens(facts: MoveFacts): AllowedTokens {
  return tokensOf(
    [
      facts.played.san,
      facts.best.san,
      ...facts.best.pv,
      ...(facts.reply ? [facts.reply.san, ...facts.reply.pv] : []),
      ...(facts.threatIgnored
        ? [facts.threatIgnored.san, ...facts.threatIgnored.pv]
        : []),
    ],
    facts,
  );
}

/**
 * Moves of the game facts (played and best move of each key moment, its
 * ignored threat) and every square written in them (decision C31).
 */
export function summaryAllowedTokens(facts: GameFacts): AllowedTokens {
  return tokensOf(
    facts.keyMoments.flatMap((moment) => [
      moment.played.san,
      moment.best,
      ...(moment.threatIgnored
        ? [moment.threatIgnored.san, ...moment.threatIgnored.pv]
        : []),
    ]),
    facts,
  );
}

/**
 * First token of `text` that looks like a move absent from the facts,
 * null if every move comes from them. English notation is never in the
 * facts (decision C22).
 */
export function inventedMove(
  text: string,
  allowed: AllowedTokens,
): string | null {
  for (const token of moveTokens(text)) {
    const move = normalizeMove(token);
    const known =
      allowed.moves.has(move) ||
      (BARE_SQUARE.test(move) && allowed.squares.has(move));
    if (!known) {
      return token;
    }
  }
  return null;
}

/**
 * Part of a streamed answer whose tokens are complete: up to the last
 * white space (decision C23).
 */
export function completePart(text: string): string {
  const last = /\s\S*$/.exec(text);
  return last ? text.slice(0, last.index) : "";
}

/** Whether a whole answer can be shown: not empty, without invented move. */
export function isValidAnswer(text: string, allowed: AllowedTokens): boolean {
  return text.trim() !== "" && inventedMove(text, allowed) === null;
}
