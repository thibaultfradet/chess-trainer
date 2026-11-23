import { describe, expect, it } from "vitest";
import { PUZZLE_THEMES } from "../src/domain/puzzles/themes.ts";
import {
  bandQuotas,
  candidateOf,
  compareCandidates,
  isPlayablePuzzle,
  parseLichessRow,
  qualityTier,
  selectPuzzles,
  type Candidate,
  type LichessRow,
} from "./puzzleSelection.ts";

const LINE =
  "00008,r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24,f2g3 e6e7 b2b1 b3c1 b1c1 h6c1,1819,77,95,10446,crushing hangingPiece long middlegame,https://lichess.org/game/787zsVup/black#48,,";

function row(overrides: Partial<LichessRow["puzzle"]> & Partial<LichessRow>) {
  const base = parseLichessRow(LINE);
  const { popularity, plays, ...puzzle } = overrides;
  return {
    puzzle: { ...base.puzzle, ...puzzle },
    popularity: popularity ?? base.popularity,
    plays: plays ?? base.plays,
  };
}

function candidate(
  overrides: Partial<Candidate> & { index: number },
): Candidate {
  return {
    band: 1000,
    tier: 0,
    popularity: 90,
    plays: 1000,
    themes: [],
    ...overrides,
  };
}

const theme = (name: (typeof PUZZLE_THEMES)[number]) =>
  PUZZLE_THEMES.indexOf(name);

describe("parseLichessRow", () => {
  it("reads every column of a lichess line", () => {
    expect(parseLichessRow(LINE)).toEqual({
      puzzle: {
        id: "00008",
        fen: "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24",
        moves: ["f2g3", "e6e7", "b2b1", "b3c1", "b1c1", "h6c1"],
        rating: 1819,
        ratingDeviation: 77,
        themes: ["crushing", "hangingPiece", "long", "middlegame"],
        game: "game/787zsVup/black#48",
      },
      popularity: 95,
      plays: 10446,
    });
  });

  it("rejects a line with an unknown theme", () => {
    expect(() =>
      parseLichessRow(LINE.replace("crushing", "brandNewTheme")),
    ).toThrow(/brandNewTheme/);
  });

  it("rejects a line with quotes or missing columns", () => {
    expect(() => parseLichessRow(LINE.replace("00008", '"00008"'))).toThrow();
    expect(() => parseLichessRow("00008,fen,moves")).toThrow();
  });

  it("rejects a rating that is not a number", () => {
    expect(() => parseLichessRow(LINE.replace(",1819,", ",abc,"))).toThrow();
  });
});

describe("qualityTier", () => {
  it("puts a reliable, popular and much played puzzle in the strict tier", () => {
    expect(
      qualityTier(row({ ratingDeviation: 80, popularity: 90, plays: 1000 })),
    ).toBe(0);
  });

  it("puts a puzzle that only passes the relaxed filter in tier 1", () => {
    expect(
      qualityTier(row({ ratingDeviation: 90, popularity: 80, plays: 300 })),
    ).toBe(1);
  });

  it("drops a puzzle below the relaxed filter", () => {
    expect(qualityTier(row({ ratingDeviation: 91 }))).toBeNull();
    expect(qualityTier(row({ popularity: 79 }))).toBeNull();
    expect(qualityTier(row({ plays: 299 }))).toBeNull();
  });
});

describe("candidateOf", () => {
  it("keeps the band, the tier and the theme indices", () => {
    expect(candidateOf(parseLichessRow(LINE), 7)).toEqual({
      index: 7,
      band: 1800,
      tier: 0,
      popularity: 95,
      plays: 10446,
      themes: [
        theme("crushing"),
        theme("hangingPiece"),
        theme("long"),
        theme("middlegame"),
      ],
    });
  });

  it("drops a rating outside 400-2999", () => {
    expect(candidateOf(row({ rating: 399 }), 0)).toBeNull();
    expect(candidateOf(row({ rating: 3000 }), 0)).toBeNull();
  });
});

describe("isPlayablePuzzle", () => {
  it("accepts a legal position with legal moves", () => {
    expect(isPlayablePuzzle(parseLichessRow(LINE).puzzle)).toBe(true);
  });

  it("rejects an illegal move, an invalid FEN or a missing solution", () => {
    const { puzzle } = parseLichessRow(LINE);
    expect(isPlayablePuzzle({ ...puzzle, moves: ["f2g3", "e6e8"] })).toBe(
      false,
    );
    expect(isPlayablePuzzle({ ...puzzle, fen: "8/8/8 w - - 0 1" })).toBe(false);
    expect(isPlayablePuzzle({ ...puzzle, moves: ["f2g3"] })).toBe(false);
  });
});

describe("compareCandidates", () => {
  it("orders by tier, popularity, plays, then file order", () => {
    const list = [
      candidate({ index: 4, tier: 1, popularity: 100 }),
      candidate({ index: 3, popularity: 91 }),
      candidate({ index: 2, popularity: 95, plays: 500 }),
      candidate({ index: 1, popularity: 95, plays: 500 }),
      candidate({ index: 0, popularity: 95, plays: 900 }),
    ];
    expect([...list].sort(compareCandidates).map((c) => c.index)).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });
});

describe("bandQuotas", () => {
  it("shares evenly when every band has enough", () => {
    const quotas = bandQuotas(
      new Map([
        [400, 100],
        [600, 100],
        [800, 100],
      ]),
      new Map(),
      90,
    );
    expect([...quotas]).toEqual([
      [400, 30],
      [600, 30],
      [800, 30],
    ]);
  });

  it("gives what a short band cannot take to the others", () => {
    const quotas = bandQuotas(
      new Map([
        [400, 10],
        [600, 100],
        [800, 100],
      ]),
      new Map(),
      90,
    );
    expect([...quotas]).toEqual([
      [400, 10],
      [600, 40],
      [800, 40],
    ]);
  });

  it("keeps the puzzles already chosen and gives the rest to the lowest bands", () => {
    const quotas = bandQuotas(
      new Map([
        [400, 100],
        [600, 100],
        [800, 100],
      ]),
      new Map([[800, 50]]),
      91,
    );
    expect([...quotas]).toEqual([
      [400, 21],
      [600, 20],
      [800, 50],
    ]);
  });

  it("throws when the bands cannot provide the total", () => {
    expect(() => bandQuotas(new Map([[400, 10]]), new Map(), 11)).toThrow();
  });
});

describe("selectPuzzles", () => {
  it("guarantees the rare themes before filling the bands", () => {
    const fork = theme("fork");
    const rare = theme("underPromotion");
    const candidates = [
      candidate({ index: 0, popularity: 99, themes: [fork] }),
      candidate({ index: 1, popularity: 98, themes: [fork] }),
      candidate({ index: 2, popularity: 97, themes: [fork] }),
      candidate({ index: 3, popularity: 50, tier: 1, themes: [rare] }),
    ];
    const selected = selectPuzzles(candidates, { total: 2, themeMinimum: 1 });
    expect([...selected].sort()).toEqual([0, 3]);
  });

  it("fills each band with its best candidates up to its quota", () => {
    const candidates = [
      candidate({ index: 0, band: 400, popularity: 90 }),
      candidate({ index: 1, band: 400, popularity: 99 }),
      candidate({ index: 2, band: 600, popularity: 95 }),
      candidate({ index: 3, band: 600, popularity: 96 }),
    ];
    const selected = selectPuzzles(candidates, { total: 2, themeMinimum: 0 });
    expect([...selected].sort()).toEqual([1, 3]);
  });

  it("throws when the themes alone exceed the total", () => {
    const candidates = [
      candidate({ index: 0, themes: [theme("fork")] }),
      candidate({ index: 1, themes: [theme("pin")] }),
    ];
    expect(() =>
      selectPuzzles(candidates, { total: 1, themeMinimum: 1 }),
    ).toThrow();
  });
});
