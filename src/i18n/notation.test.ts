import { describe, expect, it } from "vitest";
import { frenchSan, moveLabel, moveNumber } from "./notation.ts";

describe("frenchSan", () => {
  it("translates the piece letters", () => {
    expect(frenchSan("Kh1")).toBe("Rh1");
    expect(frenchSan("Qh5")).toBe("Dh5");
    expect(frenchSan("Rxe5")).toBe("Txe5");
    expect(frenchSan("Bxf7+")).toBe("Fxf7+");
    expect(frenchSan("Nf3")).toBe("Cf3");
  });

  it("keeps pawn moves, castling and squares", () => {
    expect(frenchSan("e4")).toBe("e4");
    expect(frenchSan("bxc6")).toBe("bxc6");
    expect(frenchSan("O-O")).toBe("O-O");
    expect(frenchSan("O-O-O#")).toBe("O-O-O#");
  });

  it("translates promotions and disambiguations", () => {
    expect(frenchSan("exd8=Q+")).toBe("exd8=D+");
    expect(frenchSan("b1=N")).toBe("b1=C");
    expect(frenchSan("Rae1")).toBe("Tae1");
    expect(frenchSan("N5xd4#")).toBe("C5xd4#");
  });
});

describe("moveNumber", () => {
  it("writes a dot for White and an ellipsis for Black", () => {
    expect(moveNumber(12, "white")).toBe("12.");
    expect(moveNumber(12, "black")).toBe("12…");
  });
});

describe("moveLabel", () => {
  it("writes the number before the move", () => {
    expect(moveLabel(12, "white", "Cf3")).toBe("12. Cf3");
    expect(moveLabel(12, "black", "Cf6")).toBe("12… Cf6");
  });
});
