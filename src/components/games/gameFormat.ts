// Pure display helpers of the games page.
import type { ByColor } from "chessops";
import { fr } from "../../i18n/fr.ts";
import type { GameRecord, GameResult } from "../../services/db/schema.ts";
import { formatAccuracy } from "../analysis/analysisFormat.ts";
import type {
  ApiImportEnd,
  ApiImportProgress,
  ApiPlatform,
} from "../../services/import/apiImport.ts";
import type {
  ImportSummary,
  SourcedImportError,
} from "../../services/import/importGames.ts";
import type { PgnImportError } from "../../services/import/pgn.ts";

const labels = fr.pages.games;

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** `24/10/2026 15:40`. */
export function formatDateTime(time: number): string {
  return dateTimeFormat.format(time).replace(",", "");
}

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

/**
 * Accuracy of the user (`87,4`), or of both players (`White – Black`) when
 * the user color is unknown, as the opponent column.
 */
export function accuracyLabel(
  game: GameRecord,
  accuracies: ByColor<number | null>,
): string {
  return game.userColor === null
    ? `${formatAccuracy(accuracies.white)} – ${formatAccuracy(accuracies.black)}`
    : formatAccuracy(accuracies[game.userColor]);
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

const apiLabels = labels.importModal.api;

/**
 * Progress of an API import: `Chess.com : archive 3 / 12`,
 * `Lichess : 148 parties reçues`, or the archive search before the first.
 */
export function apiProgressText(
  platform: ApiPlatform,
  progress: ApiImportProgress | null,
): string {
  if (progress?.platform === "chesscom") {
    return apiLabels.archive(progress.archive, progress.archives);
  }
  if (progress?.platform === "lichess") {
    return apiLabels.received(progress.received);
  }
  return platform === "chesscom"
    ? apiLabels.searchingArchives
    : apiLabels.received(0);
}

export function rateLimitText(platform: ApiPlatform): string {
  return apiLabels.rateLimitWait(labels.platforms[platform]);
}

/** Message of an import end other than success, null for success. */
export function apiEndText(
  platform: ApiPlatform,
  end: ApiImportEnd,
): string | null {
  const name = labels.platforms[platform];
  switch (end.kind) {
    case "done":
      return null;
    case "cancelled":
      return apiLabels.cancelled;
    case "failed":
      switch (end.error) {
        case "userNotFound":
          return apiLabels.errors.userNotFound(name);
        case "rateLimited":
          return apiLabels.errors.rateLimited(name);
        case "http":
          return apiLabels.errors.http(name);
        case "network":
          return apiLabels.errors.network;
      }
  }
}
