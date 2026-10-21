import { describe, expect, it } from "vitest";
import { fr } from "./fr.ts";

function collectLabels(node: unknown): string[] {
  if (typeof node === "string") {
    return [node];
  }
  if (typeof node === "object" && node !== null) {
    return Object.values(node).flatMap(collectLabels);
  }
  return [];
}

describe("fr labels", () => {
  it("contains only non-empty strings", () => {
    const labels = collectLabels(fr);
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) {
      expect(label.trim()).not.toBe("");
    }
  });
});
