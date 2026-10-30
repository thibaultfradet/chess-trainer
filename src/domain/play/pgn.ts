// PGN of a finished game against the bot, stored in the games table.
import { Chess } from "chessops/chess";
import {
  defaultGame,
  emptyHeaders,
  extend,
  makePgn,
  type PgnNodeData,
} from "chessops/pgn";
import { makeSanAndPlay } from "chessops/san";
import { parseLegalUci } from "../position.ts";

export interface BotGameHeaders {
  event: string;
  /** PGN date, `YYYY.MM.DD`. */
  date: string;
  white: string;
  black: string;
  result: "1-0" | "0-1" | "1/2-1/2";
  /** PGN time control, `180+2`. */
  timeControl: string;
}

/**
 * PGN of a game played from the initial position, `moves` in UCI. Headers
 * in the order Event, Date, White, Black, Result, TimeControl.
 */
export function botGamePgn(
  headers: BotGameHeaders,
  moves: readonly string[],
): string {
  const game = defaultGame<PgnNodeData>(emptyHeaders);
  game.headers.set("Event", headers.event);
  game.headers.set("Date", headers.date);
  game.headers.set("White", headers.white);
  game.headers.set("Black", headers.black);
  game.headers.set("Result", headers.result);
  game.headers.set("TimeControl", headers.timeControl);
  const pos = Chess.default();
  extend(
    game.moves,
    moves.map((uci) => ({ san: makeSanAndPlay(pos, parseLegalUci(pos, uci)) })),
  );
  return makePgn(game);
}
