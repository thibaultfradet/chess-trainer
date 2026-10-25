// Pure display helpers of the games page.
import { fr } from "../../i18n/fr.ts";
import type { GameRecord, GameResult } from "../../services/db/schema.ts";
import type { PgnImportError } from "../../services/import/pgn.ts";

const labels = fr.pages.games;

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** `15/03/2024`, or a dash when the date is unknown. */
export function formatDate(playedAt: number | null): string {
  return playedAt === null ? fr.common.none : dateFormat.format(playedAt);
}

export function formatTimeClass(game: GameRecord): string {
  return game.timeClass === null
    ? fr.common.none
    : labels.timeClasses[game.timeClass];
}

function player(name: string, elo: number | null): string {
  return elo === null ? name : `${name} (${elo})`;
}

/**
 * Opponent and their Elo, or both players (`White – Black`) when the user
 * color is unknown.
 */
export function opponentLabel(game: GameRecord): string {
  const white = player(game.white, game.whiteElo);
  const black = player(game.black, game.blackElo);
  switch (game.userColor) {
    case "white":
      return black;
    case "black":
      return white;
    case null:
      return `${white} – ${black}`;
  }
}

export type ResultBadge =
  | { kind: "outcome"; outcome: "win" | "draw" | "loss" }
  | { kind: "score"; score: string };

const SCORES: Record<Exclude<GameResult, "*">, string> = {
  "1-0": "1-0",
  "0-1": "0-1",
  "1/2-1/2": "½-½",
};

/**
 * Result from the user's point of view, the raw score when the user color is
 * unknown, null for an unknown result (`*`).
 */
export function resultBadge(game: GameRecord): ResultBadge | null {
  if (game.result === "*") {
    return null;
  }
  if (game.userColor === null) {
    return { kind: "score", score: SCORES[game.result] };
  }
  if (game.result === "1/2-1/2") {
    return { kind: "outcome", outcome: "draw" };
  }
  const whiteWon = game.result === "1-0";
  const userIsWhite = game.userColor === "white";
  return {
    kind: "outcome",
    outcome: whiteWon === userIsWhite ? "win" : "loss",
  };
}

export interface ImportSummary {
  added: number;
  duplicates: number;
  errors: SourcedImportError[];
}

export interface SourcedImportError extends PgnImportError {
  /** Name of the file the game comes from, null for a pasted text. */
  fileName: string | null;
}

/** `12 parties importées, 3 doublons ignorés, 1 erreur` (zeros omitted). */
export function summaryText({ added, duplicates, errors }: ImportSummary) {
  const parts = [labels.summary.imported(added)];
  if (duplicates > 0) {
    parts.push(labels.summary.duplicates(duplicates));
  }
  if (errors.length > 0) {
    parts.push(labels.summary.errors(errors.length));
  }
  return parts.join(", ");
}

function reasonText(error: PgnImportError): string {
  const { reason } = error;
  const messages = labels.importErrors;
  switch (reason.kind) {
    case "syntax":
      return messages.syntax;
    case "invalidPosition":
      return messages.invalidPosition;
    case "unsupportedVariant":
      return messages.unsupportedVariant(reason.variant);
    case "noMoves":
      return messages.noMoves;
    case "illegalMove": {
      const separator = reason.color === "white" ? "." : "…";
      return messages.illegalMove(
        `${reason.moveNumber}${separator} ${reason.san}`,
      );
    }
  }
}

/** `Partie 2 (Carla – alice) : coup 2… Qh5 illégal`. */
export function errorText(error: SourcedImportError): string {
  const game = labels.importErrors.game(error.index, error.fileName);
  return `${game} (${error.white} – ${error.black}) : ${reasonText(error)}`;
}
