// Classification colors, docs/UI.md §2.
import type { Classification } from "../domain/types.ts";

export const CLASSIFICATION_COLORS: Record<Classification, string> = {
  brilliant: "#1baca6",
  excellent: "#5b8bb0",
  best: "#81b64c",
  veryGood: "#96bc4b",
  good: "#95b776",
  book: "#a88865",
  forced: "#97a0a8",
  inaccuracy: "#f7c045",
  mistake: "#ffa459",
  blunder: "#fa412d",
  miss: "#ff7769",
};

/** Display order of the classifications, docs/UI.md §2. */
export const CLASSIFICATION_DISPLAY_ORDER: readonly Classification[] = [
  "brilliant",
  "excellent",
  "best",
  "veryGood",
  "good",
  "book",
  "forced",
  "inaccuracy",
  "mistake",
  "blunder",
  "miss",
];
