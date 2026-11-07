// Facts of the coach tests: Kd2?? allows ...Nb3+ forking the king and the
// rook a1 (see src/domain/facts.test.ts).
import type { MoveFacts, PieceFact } from "../../domain/facts.ts";
import type { GameFacts } from "../../domain/gameFacts.ts";

export const ROOK_A1: PieceFact = {
  piece: "tour",
  side: "blancs",
  square: "a1",
};

export function blunderFacts(overrides: Partial<MoveFacts> = {}): MoveFacts {
  return {
    ply: 1,
    side: "blancs",
    played: { san: "Rd2", classification: "Gaffe" },
    evalBefore: { pawns: 4.5, winPercent: 85 },
    evalAfter: { pawns: -2.5, winPercent: 20 },
    winLoss: 64,
    best: { san: "Ta4", pv: ["Ta4", "Cc6", "Ta6"] },
    materialDelta: { afterPv: 0, pieces: [] },
    reply: {
      san: "Cb3+",
      pv: ["Cb3+", "Rc3", "Cxa1"],
      materialDelta: { afterPv: -5, pieces: ["tour a1 (blancs)"] },
    },
    allowed: [
      { type: "pièce en prise", piece: ROOK_A1, loss: 5 },
      { type: "pièce non défendue", piece: ROOK_A1 },
      {
        type: "fourchette",
        attacker: { piece: "cavalier", side: "noirs", square: "b3" },
        targets: [ROOK_A1, { piece: "roi", side: "blancs", square: "d2" }],
      },
    ],
    missed: [
      {
        type: "pièce en prise",
        piece: { piece: "cavalier", side: "noirs", square: "d4" },
        loss: 3,
      },
    ],
    hanging: [],
    ...overrides,
  };
}

/** Facts of a game whose key moment is the blunder above, by White. */
export function summaryFacts(overrides: Partial<GameFacts> = {}): GameFacts {
  const blunder = blunderFacts({
    threatIgnored: {
      san: "Cc2+",
      pv: ["Cc2+", "Rd1", "Cxa1"],
      gain: 5,
      motifs: [],
    },
  });
  return {
    userSide: "blancs",
    result: "victoire des noirs",
    opening: "Ruy Lopez",
    accuracy: { blancs: 72.1, noirs: 87.4 },
    counts: {
      blancs: { Théorie: 3, Gaffe: 1 },
      noirs: { Théorie: 3, "Meilleur coup": 2 },
    },
    keyMoments: [
      {
        number: "40.",
        side: "blancs",
        played: blunder.played,
        best: blunder.best.san,
        winBefore: 85,
        winAfter: 20,
        winLoss: 64,
        allowed: blunder.allowed,
        missed: blunder.missed,
        hanging: blunder.hanging,
        threatIgnored: blunder.threatIgnored!,
      },
    ],
    ...overrides,
  };
}
