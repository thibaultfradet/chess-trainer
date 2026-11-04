// Pure display helpers of the analysis page.
import type { Classification } from "../../domain/types.ts";
import { CLASSIFICATION_DISPLAY_ORDER } from "../../icons/classificationColors.ts";
import { fr } from "../../i18n/fr.ts";
import type { AnalysisRecord, GameRecord } from "../../services/db/schema.ts";

const accuracyFormat = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** `87,4`, or a dash when the player has no counted move. */
export function formatAccuracy(accuracy: number | null): string {
  return accuracy === null ? fr.common.none : accuracyFormat.format(accuracy);
}

export interface CountRow {
  classification: Classification;
  white: number;
  black: number;
}

/** One row per category, zeros included, in the order of docs/UI.md §2. */
export function countRows(analysis: AnalysisRecord): CountRow[] {
  const { white, black } = analysis.players;
  return CLASSIFICATION_DISPLAY_ORDER.map((classification) => ({
    classification,
    white: white.counts[classification],
    black: black.counts[classification],
  }));
}

/**
 * « Indices : 2 · Annulations : 1 » for a game against the bot, null for
 * the other games.
 */
export function assistanceText(game: GameRecord): string | null {
  if (game.platform !== "bot") {
    return null;
  }
  return fr.pages.analysis.report.assistance(
    game.hintsUsed ?? 0,
    game.undosUsed ?? 0,
  );
}
