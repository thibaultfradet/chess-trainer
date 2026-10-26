// Pure display helpers of the analysis page.
import type { Classification } from "../../domain/types.ts";
import { CLASSIFICATION_DISPLAY_ORDER } from "../../icons/classificationColors.ts";
import { fr } from "../../i18n/fr.ts";
import type { AnalysisRecord } from "../../services/db/schema.ts";

const labels = fr.pages.analysis;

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
 * Temporary text summary of an analysis, until the report (ticket 2.3):
 * the accuracy line, then one line per category played by either side, in
 * the order of docs/UI.md §2.
 */
export function rawSummaryLines(analysis: AnalysisRecord): string[] {
  const { white, black } = analysis.players;
  const counts = CLASSIFICATION_DISPLAY_ORDER.filter(
    (c) => white.counts[c] + black.counts[c] > 0,
  ).map((c) =>
    labels.count(fr.classifications[c], white.counts[c], black.counts[c]),
  );
  return [
    labels.accuracy(
      formatAccuracy(white.accuracy),
      formatAccuracy(black.accuracy),
    ),
    ...counts,
  ];
}
