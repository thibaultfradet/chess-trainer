import { describe, expect, it } from "vitest";
import { makeFen } from "chessops/fen";
import type { ClassifiedMove } from "./classify.ts";
import { buildMoveFacts } from "./facts.ts";
import { parsePosition, playUci } from "./position.ts";
import type { Classification, EngineLine, Score } from "./types.ts";

const line = (score: Score, pv: string[], multipv = 1): EngineLine => ({
  multipv,
  depth: 18,
  score,
  pv,
});

function classified(
  fenBefore: string,
  uci: string,
  classification: Classification,
  winBefore: number,
  winAfter: number,
): ClassifiedMove {
  const pos = parsePosition(fenBefore);
  const color = pos.turn;
  playUci(pos, uci);
  return {
    index: 0,
    color,
    uci,
    fenBefore,
    fenAfter: makeFen(pos.toSetup()),
    classification,
    winBefore,
    winAfter,
    loss: Math.max(0, winBefore - winAfter),
    accuracy: null,
  };
}

// White to move: Ra1 against the knight d4. Kd2?? allows ...Nb3+, which
// forks the king and the rook.
const FORK_FEN = "4k3/8/8/8/3n4/8/8/R3K3 w - - 0 1";

describe("buildMoveFacts", () => {
  it("builds the facts of a blunder that allows a fork", () => {
    const facts = buildMoveFacts({
      ply: 1,
      move: classified(FORK_FEN, "e1d2", "blunder", 84.6, 20.2),
      evalBefore: {
        fen: FORK_FEN,
        depth: 18,
        lines: [
          line({ kind: "cp", value: 450 }, ["a1a4", "d4c6", "a4a6"]),
          line({ kind: "cp", value: 300 }, ["e1d1"], 2),
        ],
      },
      bestLineAfter: line({ kind: "cp", value: -254 }, [
        "d4b3",
        "d2c3",
        "b3a1",
      ]),
      threat: null,
    });
    const rook = { piece: "tour", side: "blancs", square: "a1" };
    const knight = { piece: "cavalier", side: "noirs", square: "d4" };
    expect(facts).toEqual({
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
        { type: "pièce en prise", piece: rook, loss: 5 },
        { type: "pièce non défendue", piece: rook },
        {
          type: "fourchette",
          attacker: { piece: "cavalier", side: "noirs", square: "b3" },
          targets: [rook, { piece: "roi", side: "blancs", square: "d2" }],
        },
      ],
      missed: [
        { type: "pièce en prise", piece: knight, loss: 3 },
        { type: "pièce non défendue", piece: knight },
      ],
      hanging: [],
    });
  });

  it("reports an allowed back-rank mate, from the player's point of view", () => {
    // Black to move: ...Kh8?? allows Ra8#.
    const fen = "6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1";
    const facts = buildMoveFacts({
      ply: 2,
      move: classified(fen, "g8h8", "blunder", 1.6, 0),
      evalBefore: {
        fen,
        depth: 18,
        lines: [line({ kind: "cp", value: 512 }, ["h7h6", "g1f1"])],
      },
      bestLineAfter: line({ kind: "mate", value: 1 }, ["a1a8"]),
      threat: null,
    });
    expect(facts.side).toBe("noirs");
    expect(facts.evalBefore).toEqual({ pawns: -5.1, winPercent: 2 });
    expect(facts.evalAfter).toEqual({ mateIn: -1, winPercent: 0 });
    expect(facts.reply).toEqual({
      san: "Ta8#",
      pv: ["Ta8#"],
      materialDelta: { afterPv: 0, pieces: [] },
    });
    expect(facts.allowed).toEqual([
      { type: "mat du couloir", winner: "blancs", moves: 1 },
    ]);
    expect(facts.missed).toEqual([]);
  });

  it("leaves out an allowed mate that already stood before the move", () => {
    // Black to move, with the engine announcing a mate in 2 against Black
    // in P0 (made-up evaluation): the mate after ...Kh8 already stood.
    const fen = "6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1";
    const facts = buildMoveFacts({
      ply: 2,
      move: classified(fen, "g8h8", "best", 0, 0),
      evalBefore: {
        fen,
        depth: 18,
        lines: [line({ kind: "mate", value: 2 }, ["g8h8", "a1a8"])],
      },
      bestLineAfter: line({ kind: "mate", value: 1 }, ["a1a8"]),
      threat: null,
    });
    expect(facts.allowed).toEqual([]);
  });

  it("reports a missed mate", () => {
    // White to move: Ra8# was there, Kf1 was played.
    const fen = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1";
    const facts = buildMoveFacts({
      ply: 1,
      move: classified(fen, "g1f1", "miss", 100, 80),
      evalBefore: {
        fen,
        depth: 18,
        lines: [line({ kind: "mate", value: 1 }, ["a1a8"])],
      },
      bestLineAfter: line({ kind: "cp", value: 500 }, ["h7h6"]),
      threat: null,
    });
    expect(facts.evalBefore).toEqual({ mateIn: 1, winPercent: 100 });
    expect(facts.missed).toEqual([
      { type: "mat du couloir", winner: "blancs", moves: 1 },
    ]);
  });

  it("gives the move that mates and leaves out the reply", () => {
    // Ra8# is played: nothing is missed, the game is over.
    const fen = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1";
    const facts = buildMoveFacts({
      ply: 1,
      move: classified(fen, "a1a8", "excellent", 100, 100),
      evalBefore: {
        fen,
        depth: 18,
        lines: [line({ kind: "mate", value: 1 }, ["a1a8"])],
      },
      bestLineAfter: null,
      threat: null,
    });
    expect(facts.played).toEqual({ san: "Ta8#", classification: "Excellent" });
    expect(facts.evalAfter).toEqual({ mateIn: 0, winPercent: 100 });
    expect(facts.reply).toBeUndefined();
    expect(facts.allowed).toEqual([]);
    expect(facts.missed).toEqual([]);
  });

  it("reports an ignored threat", () => {
    // Ra1-b1?? leaves on the threat ...Nc2+, found in P0 with the turn
    // given to Black.
    const facts = buildMoveFacts({
      ply: 1,
      move: classified(FORK_FEN, "a1b1", "blunder", 84.6, 15),
      evalBefore: {
        fen: FORK_FEN,
        depth: 18,
        lines: [line({ kind: "cp", value: 450 }, ["a1a4"])],
      },
      bestLineAfter: line({ kind: "cp", value: -400 }, ["d4c2", "e1d2"]),
      threat: {
        fen: "4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1",
        pv: ["d4c2", "e1d2", "c2a1"],
        outcome: { gain: 5, mateIn: null },
      },
    });
    const rook = { piece: "tour", side: "blancs", square: "a1" };
    expect(facts.threatIgnored).toEqual({
      san: "Cc2+",
      pv: ["Cc2+", "Rd2", "Cxa1"],
      gain: 5,
      motifs: [
        { type: "pièce en prise", piece: rook, loss: 5 },
        { type: "pièce non défendue", piece: rook },
        {
          type: "fourchette",
          attacker: { piece: "cavalier", side: "noirs", square: "c2" },
          targets: [rook, { piece: "roi", side: "blancs", square: "e1" }],
        },
      ],
    });
  });

  it("names the opening and misses nothing when the best move is played", () => {
    // 1. e4 e5: P0 is the King's Pawn Game.
    const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    const facts = buildMoveFacts({
      ply: 2,
      move: classified(fen, "e7e5", "excellent", 45, 45),
      evalBefore: {
        fen,
        depth: 18,
        lines: [line({ kind: "cp", value: 30 }, ["e7e5", "g1f3"])],
      },
      bestLineAfter: line({ kind: "cp", value: 30 }, ["g1f3"]),
      threat: null,
    });
    expect(facts.opening).toBe("King's Pawn Game");
    expect(facts.evalBefore).toEqual({ pawns: -0.3, winPercent: 45 });
    expect(facts.missed).toEqual([]);
  });

  it("records the pieces taken along the best line and the pieces en prise", () => {
    // Black to move could take the knight e5 (...Qxe5+), but ...Qc6??
    // puts the queen en prise to the knight.
    const fen = "4k3/8/3q4/4N3/8/8/8/4K3 b - - 0 1";
    const facts = buildMoveFacts({
      ply: 1,
      move: classified(fen, "d6c6", "blunder", 99, 2),
      evalBefore: {
        fen,
        depth: 18,
        lines: [line({ kind: "cp", value: -900 }, ["d6e5", "e1d1"])],
      },
      bestLineAfter: line({ kind: "cp", value: 300 }, ["e5c6"]),
      threat: null,
    });
    expect(facts.hanging).toEqual([
      { piece: "dame", side: "noirs", square: "c6" },
    ]);
    expect(facts.best).toEqual({ san: "Dxe5+", pv: ["Dxe5+", "Rd1"] });
    expect(facts.materialDelta).toEqual({
      afterPv: 3,
      pieces: ["cavalier e5 (blancs)"],
    });
  });
});
