// Usernames of the user ("Mes pseudos") and the color they played.
import { createGamesRepo } from "../db/gamesRepo.ts";
import {
  db as defaultDb,
  type ChessTrainerDb,
  type PlayerColor,
  type Usernames,
} from "../db/schema.ts";
import { createSettingsRepo } from "../db/settingsRepo.ts";

export const EMPTY_USERNAMES: Usernames = { chesscom: "", lichess: "" };

/** Non-empty usernames, all platforms together. */
export function usernameList(usernames: Usernames): string[] {
  return [usernames.chesscom, usernames.lichess]
    .map((name) => name.trim())
    .filter(Boolean);
}

/**
 * Color of the user in a game: the side whose name matches one of the
 * usernames, case-insensitively. Null when none matches.
 */
export function userColorOf(
  white: string,
  black: string,
  usernames: readonly string[],
): PlayerColor | null {
  const names = new Set(
    usernames.map((name) => name.trim().toLowerCase()).filter(Boolean),
  );
  if (names.has(white.trim().toLowerCase())) {
    return "white";
  }
  if (names.has(black.trim().toLowerCase())) {
    return "black";
  }
  return null;
}

/** True when both sets of usernames are equal once trimmed. */
export function sameUsernames(a: Usernames, b: Usernames): boolean {
  return (
    a.chesscom.trim() === b.chesscom.trim() &&
    a.lichess.trim() === b.lichess.trim()
  );
}

export async function loadUsernames(
  db: ChessTrainerDb = defaultDb,
): Promise<Usernames> {
  return (await createSettingsRepo(db).get("usernames")) ?? EMPTY_USERNAMES;
}

/**
 * Saves the usernames (trimmed) and recomputes the user color of every
 * stored game, in a single transaction. Games against the bot keep the
 * color the user played.
 */
export async function saveUsernames(
  usernames: Usernames,
  db: ChessTrainerDb = defaultDb,
): Promise<Usernames> {
  const cleaned: Usernames = {
    chesscom: usernames.chesscom.trim(),
    lichess: usernames.lichess.trim(),
  };
  const names = usernameList(cleaned);
  await db.transaction("rw", db.settings, db.games, async () => {
    await createSettingsRepo(db).set("usernames", cleaned);
    await createGamesRepo(db).updateUserColors((game) =>
      game.platform === "bot"
        ? game.userColor
        : userColorOf(game.white, game.black, names),
    );
  });
  return cleaned;
}
