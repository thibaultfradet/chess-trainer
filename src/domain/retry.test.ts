import { INITIAL_FEN } from "chessops/fen";
import { describe, expect, it } from "vitest";
import {
  isRetryAccepted,
  isSameMove,
  RETRY_MAX_LOSS,
  retryWinAfter,
} from "./retry.ts";
import type { EngineLine } from "./types.ts";
import { winPercentFromCp } from "./winPercent.ts";

const line = (score: EngineLine["score"]): EngineLine => ({
  multipv: 1,
  depth: 18,
  score,
  pv: [],
});

/** 1. f3 e5 2. g4 Qh4#: White is checkmated. */
const FOOLS_MATE =
  "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
/** Black to move has no legal move and is not in check. */
const STALEMATE = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";

describe("isRetryAccepted", () => {
  it("accepts the Very good threshold of 2", () => {
    expect(RETRY_MAX_LOSS).toBe(2);
  });

  it("accepts a loss up to 2 win% points", () => {
    expect(isRetryAccepted(60, 60)).toBe(true);
    expect(isRetryAccepted(60, 59)).toBe(true);
    expect(isRetryAccepted(60, 58)).toBe(true);
  });

  it("rejects a loss above 2 win% points", () => {
    expect(isRetryAccepted(60, 57.99)).toBe(false);
    expect(isRetryAccepted(90, 40)).toBe(false);
  });

  it("accepts a move better than the engine line", () => {
    expect(isRetryAccepted(40, 70)).toBe(true);
  });
});

describe("retryWinAfter", () => {
  it("reads the best line from the mover's point of view", () => {
    const after = line({ kind: "cp", value: 120 });
    expect(retryWinAfter(INITIAL_FEN, after, "white")).toBeCloseTo(
      winPercentFromCp(120),
      10,
    );
    expect(retryWinAfter(INITIAL_FEN, after, "black")).toBeCloseTo(
      100 - winPercentFromCp(120),
      10,
    );
  });

  it("gives 100 or 0 on a mate score", () => {
    const blackMates = line({ kind: "mate", value: -3 });
    expect(retryWinAfter(INITIAL_FEN, blackMates, "black")).toBe(100);
    expect(retryWinAfter(INITIAL_FEN, blackMates, "white")).toBe(0);
  });

  it("resolves checkmate and stalemate from the rules", () => {
    expect(retryWinAfter(FOOLS_MATE, null, "black")).toBe(100);
    expect(retryWinAfter(FOOLS_MATE, null, "white")).toBe(0);
    expect(retryWinAfter(STALEMATE, undefined, "white")).toBe(50);
  });

  it("needs a best line when the game goes on", () => {
    expect(() => retryWinAfter(INITIAL_FEN, null, "white")).toThrow();
  });
});

describe("isSameMove", () => {
  /** White can castle short. */
  const CASTLING = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";

  it("compares two moves of a position", () => {
    expect(isSameMove(INITIAL_FEN, "e2e4", "e2e4")).toBe(true);
    expect(isSameMove(INITIAL_FEN, "e2e4", "d2d4")).toBe(false);
  });

  it("accepts both castling notations", () => {
    expect(isSameMove(CASTLING, "e1g1", "e1h1")).toBe(true);
    expect(isSameMove(CASTLING, "e1c1", "e1g1")).toBe(false);
  });

  it("compares the promotion piece", () => {
    const fen = "8/4P3/8/8/8/8/k7/4K3 w - - 0 1";
    expect(isSameMove(fen, "e7e8q", "e7e8q")).toBe(true);
    expect(isSameMove(fen, "e7e8q", "e7e8n")).toBe(false);
  });

  it("rejects an illegal move", () => {
    expect(isSameMove(INITIAL_FEN, "e2e5", "e2e5")).toBe(false);
  });
});
