import { INITIAL_FEN, makeFen } from "chessops/fen";
import { describe, expect, it } from "vitest";
import { parsePosition, playUci } from "../position.ts";
import {
  endResult,
  positionEnd,
  resignationEnd,
  timeoutEnd,
} from "./gameEnd.ts";

/** Every position of a game, from `initialFen`, as FENs. */
function fensOf(moves: readonly string[], initialFen = INITIAL_FEN): string[] {
  const pos = parsePosition(initialFen);
  const fens = [makeFen(pos.toSetup())];
  for (const uci of moves) {
    playUci(pos, uci);
    fens.push(makeFen(pos.toSetup()));
  }
  return fens;
}

/** 1. f3 e5 2. g4 Qh4#: White is checkmated. */
const FOOLS_MATE =
  "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
/** Black to move has no legal move and is not in check. */
const STALEMATE = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";
/** King and rook against a lone king. */
const ROOK_ENDING = "8/8/8/4k3/8/8/8/R3K3 w - - 0 1";

const KNIGHTS_OUT_AND_BACK = ["g1f3", "g8f6", "f3g1", "f6g8"];

describe("positionEnd", () => {
  it("goes on in an ordinary position", () => {
    expect(positionEnd([INITIAL_FEN])).toBeNull();
    expect(positionEnd(fensOf(["e2e4", "e7e5"]))).toBeNull();
    expect(positionEnd([])).toBeNull();
  });

  it("ends on checkmate, won by the side that mated", () => {
    expect(positionEnd([FOOLS_MATE])).toEqual({
      winner: "black",
      cause: "checkmate",
    });
    expect(positionEnd(fensOf(["f2f3", "e7e5", "g2g4", "d8h4"]))).toEqual({
      winner: "black",
      cause: "checkmate",
    });
  });

  it("draws on stalemate", () => {
    expect(positionEnd([STALEMATE])).toEqual({
      winner: null,
      cause: "stalemate",
    });
  });

  it("draws on insufficient material", () => {
    expect(positionEnd(["8/8/8/4k3/8/8/8/4K3 w - - 0 1"])).toEqual({
      winner: null,
      cause: "insufficientMaterial",
    });
    expect(positionEnd(["8/8/8/4k3/8/8/8/2B1K3 b - - 0 1"])).toEqual({
      winner: null,
      cause: "insufficientMaterial",
    });
    expect(positionEnd([ROOK_ENDING])).toBeNull();
  });

  it("draws on the third occurrence of a position", () => {
    const twice = fensOf(KNIGHTS_OUT_AND_BACK);
    expect(positionEnd(twice)).toBeNull();
    const thrice = fensOf([...KNIGHTS_OUT_AND_BACK, ...KNIGHTS_OUT_AND_BACK]);
    expect(positionEnd(thrice)).toEqual({
      winner: null,
      cause: "repetition",
    });
  });

  it("does not count positions with other castling rights", () => {
    // The pieces of the position after 1… e5 come back after 3… Ke8 and
    // 5… Ke8, without the castling rights.
    const fens = fensOf([
      "e2e4",
      "e7e5",
      "e1e2",
      "e8e7",
      "e2e1",
      "e7e8",
      "e1e2",
      "e8e7",
      "e2e1",
      "e7e8",
    ]);
    expect(positionEnd(fens)).toBeNull();
    // The position after 2… Ke7 comes back after 4… Ke7 and 6… Ke7.
    const longer = fensOf([
      "e2e4",
      "e7e5",
      "e1e2",
      "e8e7",
      "e2e1",
      "e7e8",
      "e1e2",
      "e8e7",
      "e2e1",
      "e7e8",
      "e1e2",
      "e8e7",
    ]);
    expect(positionEnd(longer)).toEqual({
      winner: null,
      cause: "repetition",
    });
  });

  it("draws after fifty moves without capture or pawn move", () => {
    expect(positionEnd(["8/8/8/4k3/8/8/8/R3K3 w - - 99 80"])).toBeNull();
    expect(positionEnd(["8/8/8/4k3/8/8/8/R3K3 w - - 100 80"])).toEqual({
      winner: null,
      cause: "fiftyMoves",
    });
  });

  it("prefers checkmate to the fifty-move rule", () => {
    expect(positionEnd(["R5k1/5ppp/8/8/8/8/8/6K1 b - - 100 80"])).toEqual({
      winner: "white",
      cause: "checkmate",
    });
  });
});

describe("timeoutEnd", () => {
  it("is won by the opponent of the flagged side", () => {
    expect(timeoutEnd(parsePosition(ROOK_ENDING), "black")).toEqual({
      winner: "white",
      cause: "timeout",
    });
    expect(timeoutEnd(parsePosition(INITIAL_FEN), "white")).toEqual({
      winner: "black",
      cause: "timeout",
    });
  });

  it("is a draw when the opponent cannot checkmate", () => {
    expect(timeoutEnd(parsePosition(ROOK_ENDING), "white")).toEqual({
      winner: null,
      cause: "timeout",
    });
    expect(
      timeoutEnd(parsePosition("8/8/8/4k3/8/8/8/1N2K3 w - - 0 1"), "black"),
    ).toEqual({ winner: null, cause: "timeout" });
  });
});

describe("resignationEnd", () => {
  it("is won by the opponent of the resigning side", () => {
    expect(resignationEnd("white")).toEqual({
      winner: "black",
      cause: "resignation",
    });
    expect(resignationEnd("black")).toEqual({
      winner: "white",
      cause: "resignation",
    });
  });
});

describe("endResult", () => {
  it("gives the PGN result", () => {
    expect(endResult({ winner: "white", cause: "checkmate" })).toBe("1-0");
    expect(endResult({ winner: "black", cause: "timeout" })).toBe("0-1");
    expect(endResult({ winner: null, cause: "stalemate" })).toBe("1/2-1/2");
  });
});
