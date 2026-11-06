import { describe, expect, it } from "vitest";
import type { MotifFact, PieceFact } from "../../domain/facts.ts";
import { fallbackText } from "./fallback.ts";
import { blunderFacts, ROOK_A1 } from "./testFacts.ts";

describe("fallbackText", () => {
  it("gives the best move and the allowed fork", () => {
    // The first allowed motifs (rook en prise, then the fork) are given
    // after the best move, two sentences at most.
    expect(fallbackText(blunderFacts(), "blunder")).toBe(
      "Le meilleur coup était Ta4. Ton coup permet à l'adversaire une attaque " +
        "sur la tour a1, en prise. Le meilleur coup créait une attaque sur le " +
        "cavalier d4, en prise.",
    );
  });

  it("puts the mate, the threat and the pieces en prise first", () => {
    const facts = blunderFacts({
      allowed: [{ type: "mat du couloir", winner: "noirs", moves: 2 }],
      threatIgnored: { san: "Cc2+", pv: ["Cc2+"], gain: 5, motifs: [] },
      hanging: [ROOK_A1],
    });
    expect(fallbackText(facts, "mistake")).toBe(
      "Le meilleur coup était Ta4. Ton coup permet un mat en 2 (mat du " +
        "couloir). Tu n'as pas paré la menace Cc2+.",
    );
  });

  it("names a missed mate", () => {
    const facts = blunderFacts({
      allowed: [],
      missed: [{ type: "mat imminent", winner: "blancs", moves: 3 }],
    });
    expect(fallbackText(facts, "miss")).toBe(
      "Le meilleur coup était Ta4. Tu avais un mat en 3.",
    );
  });

  it("lists the pieces left en prise", () => {
    const facts = blunderFacts({
      allowed: [],
      missed: [],
      hanging: [
        ROOK_A1,
        { piece: "dame", side: "blancs", square: "d1" },
        { piece: "cavalier", side: "blancs", square: "c3" },
      ],
    });
    expect(fallbackText(facts, "inaccuracy")).toBe(
      "Le meilleur coup était Ta4. Ton coup laisse la tour a1, la dame d1 et " +
        "le cavalier c3 en prise.",
    );
  });

  it("writes the fork with the king without its square", () => {
    const facts = blunderFacts({
      allowed: blunderFacts().allowed.slice(2),
      missed: [],
    });
    expect(fallbackText(facts, "blunder")).toBe(
      "Le meilleur coup était Ta4. Ton coup permet à l'adversaire une " +
        "fourchette du cavalier b3 sur la tour a1 et le roi.",
    );
  });

  it("writes the other motifs", () => {
    const bishop: PieceFact = { piece: "fou", side: "noirs", square: "b5" };
    const knight: PieceFact = {
      piece: "cavalier",
      side: "blancs",
      square: "c3",
    };
    const queen: PieceFact = { piece: "dame", side: "blancs", square: "d1" };
    const king: PieceFact = { piece: "roi", side: "blancs", square: "e1" };
    const cases: [MotifFact, string][] = [
      [
        {
          type: "clouage absolu",
          pinner: bishop,
          pinned: knight,
          target: king,
        },
        "un clouage du cavalier c3 par le fou b5",
      ],
      [
        { type: "enfilade", attacker: bishop, front: queen, back: knight },
        "une enfilade de la dame d1 et du cavalier c3 par le fou b5",
      ],
      [
        {
          type: "attaque à la découverte",
          moved: bishop,
          attacker: bishop,
          target: queen,
        },
        "une attaque à la découverte du fou b5 sur la dame d1",
      ],
      [
        {
          type: "échec à la découverte",
          moved: bishop,
          attacker: bishop,
          target: king,
        },
        "un échec à la découverte du fou b5",
      ],
      [
        { type: "échec double", king, checkers: [bishop, knight] },
        "un échec double du fou b5 et du cavalier c3",
      ],
      [
        { type: "surcharge", defender: queen, defended: [knight, ROOK_A1] },
        "la surcharge de la dame d1, unique défenseur du cavalier c3 et de " +
          "la tour a1",
      ],
      [
        {
          type: "menace de promotion",
          pawn: { piece: "pion", side: "noirs", square: "b2" },
          squares: ["b1"],
        },
        "une menace de promotion du pion b2",
      ],
    ];
    for (const [motif, phrase] of cases) {
      const facts = blunderFacts({ allowed: [motif], missed: [] });
      expect(fallbackText(facts, "mistake")).toBe(
        `Le meilleur coup était Ta4. Ton coup permet à l'adversaire ${phrase}.`,
      );
    }
  });

  it("gives only the best move without anything else", () => {
    const facts = blunderFacts({ allowed: [], missed: [] });
    expect(fallbackText(facts, "inaccuracy")).toBe(
      "Le meilleur coup était Ta4.",
    );
  });

  it("praises a Brilliant or Excellent move", () => {
    expect(fallbackText(blunderFacts(), "brilliant")).toBe(
      "Un vrai sacrifice, qui tient : bravo !",
    );
    expect(fallbackText(blunderFacts(), "excellent")).toBe(
      "C'était le seul bon coup : bien vu !",
    );
  });
});
