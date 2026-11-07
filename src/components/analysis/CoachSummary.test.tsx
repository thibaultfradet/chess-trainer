import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fr } from "../../i18n/fr.ts";
import type { SummaryState } from "../../stores/analysisStore.ts";
import { CoachSummaryView } from "./CoachSummary.tsx";

const labels = fr.pages.analysis.report.summary;

function render(summary: SummaryState | null): string {
  return renderToStaticMarkup(
    <CoachSummaryView summary={summary} onGenerate={() => undefined} />,
  );
}

describe("CoachSummaryView", () => {
  it("offers to generate the summary", () => {
    const html = render(null);
    expect(html).toContain(labels.title);
    expect(html).toContain(labels.generate);
  });

  it("shows only the title while the cache is read", () => {
    const html = render({ status: "checking", text: "", notice: null });
    expect(html).toContain(labels.title);
    expect(html).not.toContain(labels.generate);
    expect(html).not.toContain(fr.coach.thinking);
  });

  it("shows that the coach is thinking, then the text", () => {
    expect(render({ status: "thinking", text: "", notice: null })).toContain(
      fr.coach.thinking,
    );
    const html = render({ status: "streaming", text: "Tu as", notice: null });
    expect(html).toContain("Tu as");
    expect(html).not.toContain(labels.generate);
  });

  it("follows a fallback text with its mention, without the button", () => {
    const offline = render({
      status: "done",
      text: "Ta précision",
      notice: "offline",
    });
    expect(offline).toContain(fr.coach.simplifiedOffline);
    expect(offline).not.toContain(labels.generate);
    expect(
      render({ status: "done", text: "Ta précision", notice: "simplified" }),
    ).toContain(`>${fr.coach.simplified}<`);
  });
});
