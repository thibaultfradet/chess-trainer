import { INITIAL_FEN } from "chessops/fen";
import { describe, expect, it } from "vitest";
import { moveSound } from "./moveSound.ts";

describe("moveSound", () => {
  it("plays the move sound for a quiet move", () => {
    expect(moveSound(INITIAL_FEN, "e2e4")).toBe("move");
    expect(moveSound(INITIAL_FEN, "g1f3")).toBe("move");
  });

  it("plays the capture sound for a capture", () => {
    expect(
      moveSound(
        "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
        "e4d5",
      ),
    ).toBe("capture");
  });

  it("treats en passant as a capture", () => {
    expect(
      moveSound(
        "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3",
        "e5f6",
      ),
    ).toBe("capture");
  });

  it("plays the castling sound in both UCI notations", () => {
    const fen = "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1";
    expect(moveSound(fen, "e1g1")).toBe("castle");
    expect(moveSound(fen, "e1h1")).toBe("castle");
    expect(moveSound(fen, "e1c1")).toBe("castle");
    expect(moveSound(fen.replace(" w ", " b "), "e8c8")).toBe("castle");
  });

  it("plays the promotion sound, capture or not", () => {
    expect(moveSound("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a7a8n")).toBe(
      "promotion",
    );
    expect(moveSound("1r6/P7/7k/8/8/8/8/K7 w - - 0 1", "a7b8n")).toBe(
      "promotion",
    );
  });

  it("puts check before everything else", () => {
    // Capture with check.
    expect(moveSound("4k3/8/8/8/4r3/8/8/K3R3 w - - 0 1", "e1e4")).toBe("check");
    // Promotion with check.
    expect(moveSound("7k/P7/8/8/8/8/8/K7 w - - 0 1", "a7a8q")).toBe("check");
    // Castling with check: the rook gives check on f8.
    expect(moveSound("5k2/8/8/8/8/8/8/4K2R w K - 0 1", "e1g1")).toBe("check");
    // Checkmate.
    expect(
      moveSound(
        "rnbqkbnr/ppppp2p/5p2/6p1/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3",
        "d1h5",
      ),
    ).toBe("check");
  });

  it("puts promotion before capture", () => {
    expect(moveSound("1r5k/P7/8/8/8/8/8/K7 w - - 0 1", "a7b8n")).toBe(
      "promotion",
    );
  });

  it("throws on an illegal move", () => {
    expect(() => moveSound(INITIAL_FEN, "e2e5")).toThrow();
  });
});
