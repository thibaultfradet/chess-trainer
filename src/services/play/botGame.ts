// Stored record of a finished game against the bot, docs/BOT.md decisions
// B18 to B20: platform `bot`, id `bot:<uuid>`, PGN and assistance counters.
import type { Color } from "chessops";
import {
  timeControlHeader,
  type TimeControlId,
} from "../../domain/play/clock.ts";
import { endResult, type GameEnd } from "../../domain/play/gameEnd.ts";
import { botGamePgn, pgnDate } from "../../domain/play/pgn.ts";
import { tierElo, type BotTier } from "../../domain/play/tiers.ts";
import { fr } from "../../i18n/fr.ts";
import type { GameRecord, Usernames } from "../db/schema.ts";
import { timeClassOf } from "../import/pgn.ts";

const labels = fr.pages.play;

/** Name of the user: Lichess username, else Chess.com, else « Moi ». */
export function userPlayerName(usernames: Usernames): string {
  return (
    usernames.lichess.trim() || usernames.chesscom.trim() || labels.record.me
  );
}

/** « Bot ≈ 1200 (Lichess) » or « Stockfish (Maximum) ». */
export function botPlayerName(tier: BotTier): string {
  return tier === "maximum"
    ? labels.record.maximum
    : labels.record.bot(tierElo(tier));
}

/** `bot:` + a random UUID. */
export function botGameId(uuid: string): string {
  return `bot:${uuid}`;
}

export interface FinishedBotGame {
  id: string;
  tier: BotTier;
  userColor: Color;
  userName: string;
  timeControl: TimeControlId;
  /** Start of the game, ms since epoch. */
  startedAt: number;
  /** Moves from the initial position, UCI. */
  moves: readonly string[];
  end: GameEnd;
  hintsUsed: number;
  undosUsed: number;
}

export function botGameRecord(game: FinishedBotGame): GameRecord {
  const bot = botPlayerName(game.tier);
  const white = game.userColor === "white" ? game.userName : bot;
  const black = game.userColor === "white" ? bot : game.userName;
  const result = endResult(game.end);
  const timeControl = timeControlHeader(game.timeControl);
  return {
    id: game.id,
    platform: "bot",
    white,
    black,
    whiteElo: null,
    blackElo: null,
    result,
    playedAt: game.startedAt,
    timeControl,
    // `-` would read as correspondence: a game without a clock has no
    // time class (decision B20).
    timeClass: game.timeControl === "none" ? null : timeClassOf(timeControl),
    userColor: game.userColor,
    pgn: botGamePgn(
      {
        event: labels.record.event,
        date: pgnDate(new Date(game.startedAt)),
        white,
        black,
        result,
        timeControl,
      },
      game.moves,
    ),
    hintsUsed: game.hintsUsed,
    undosUsed: game.undosUsed,
  };
}
