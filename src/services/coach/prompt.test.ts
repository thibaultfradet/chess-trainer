import { describe, expect, it } from "vitest";
import { coachMessages, isCoached, isPraise } from "./prompt.ts";
import { blunderFacts } from "./testFacts.ts";

describe("isCoached", () => {
  it("covers the errors, Brilliant and Excellent", () => {
    for (const c of [
      "inaccuracy",
      "mistake",
      "blunder",
      "miss",
      "brilliant",
      "excellent",
    ] as const) {
      expect(isCoached(c)).toBe(true);
    }
    for (const c of ["best", "veryGood", "good", "book", "forced"] as const) {
      expect(isCoached(c)).toBe(false);
    }
    expect(isPraise("brilliant")).toBe(true);
    expect(isPraise("blunder")).toBe(false);
  });
});

describe("coachMessages", () => {
  it("asks for 2 to 4 sentences on an error, with the facts in JSON", () => {
    const facts = blunderFacts();
    const [system, user] = coachMessages(facts, "blunder");
    expect(system?.role).toBe("system");
    expect(system?.content).toContain(
      "Tu les reformules en 2 à 4 phrases simples.",
    );
    expect(system?.content).toContain("Tu tutoies le joueur.");
    expect(system?.content).toContain(
      "Tu écris les coups en notation française (R, D, T, F, C)",
    );
    expect(user?.role).toBe("user");
    expect(user?.content).toBe(
      `Faits du coup (JSON) :\n${JSON.stringify(facts, null, 2)}\n\n` +
        "Explique ce coup au joueur en 2 à 4 phrases simples.",
    );
  });

  it("asks for one short sentence on a Brilliant or Excellent move", () => {
    const [system, user] = coachMessages(blunderFacts(), "excellent");
    expect(system?.content).toContain(
      "Tu les reformules en une phrase courte.",
    );
    expect(system?.content).not.toContain("2 à 4");
    expect(user?.content).toMatch(/Félicite le joueur en une phrase courte\.$/);
  });
});
