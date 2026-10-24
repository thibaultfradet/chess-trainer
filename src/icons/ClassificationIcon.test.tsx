import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CLASSIFICATIONS } from "../domain/types.ts";
import { fr } from "../i18n/fr.ts";
import { ClassificationIcon } from "./ClassificationIcon.tsx";
import { CLASSIFICATION_COLORS } from "./classificationColors.ts";

describe("ClassificationIcon", () => {
  it.each(CLASSIFICATIONS)("renders the %s icon", (classification) => {
    const html = renderToStaticMarkup(
      <ClassificationIcon classification={classification} />,
    );
    expect(html).toContain(
      `aria-label="${fr.classifications[classification]}"`,
    );
    expect(html).toContain(`fill="${CLASSIFICATION_COLORS[classification]}"`);
    expect(html).toContain('width="18"');
    // The disc plus a glyph.
    expect(html).toMatch(/<\/circle><(text|path|polygon|g)/);
  });

  it("uses the requested size", () => {
    const html = renderToStaticMarkup(
      <ClassificationIcon classification="blunder" size={32} />,
    );
    expect(html).toContain('width="32"');
    expect(html).toContain('height="32"');
    expect(html).toContain("??");
  });

  it("gives every category its own color", () => {
    const colors = new Set(Object.values(CLASSIFICATION_COLORS));
    expect(colors.size).toBe(CLASSIFICATIONS.length);
  });
});
