import { describe, expect, it } from "vitest";
import { blunderFacts } from "./testFacts.ts";
import {
  allowedTokens,
  completePart,
  inventedMove,
  isValidAnswer,
  moveTokens,
} from "./validate.ts";

const allowed = allowedTokens(
  blunderFacts({
    threatIgnored: {
      san: "Cc2+",
      pv: ["Cc2+", "Rd2"],
      gain: 5,
      motifs: [],
    },
  }),
);

describe("moveTokens", () => {
  it("finds French and English moves in a sentence", () => {
    expect(
      moveTokens(
        "Après 12. Cf3 Nc6, exd5 et e8=D+ ou Txe5#, puis O-O-O, 0-0 et Cbd2 !",
      ),
    ).toEqual(["Cf3", "Nc6", "exd5", "e8=D+", "Txe5#", "O-O-O", "0-0", "Cbd2"]);
  });

  it("finds squares alone and ignores ordinary words", () => {
    expect(
      moveTokens("Ton fou e4 est en prise. C'est la 2e fois, Dans ce cas."),
    ).toEqual(["e4"]);
  });
});

describe("inventedMove", () => {
  it("accepts the moves of the facts, with or without check sign", () => {
    expect(
      inventedMove(
        "Rd2 permet Cb3, qui gagne la tour : il fallait jouer Ta4. Cxa1 suit.",
        allowed,
      ),
    ).toBeNull();
  });

  it("accepts the moves of the ignored threat", () => {
    expect(
      inventedMove("Tu n'as pas paré la menace Cc2+.", allowed),
    ).toBeNull();
  });

  it("accepts a square of the facts named alone", () => {
    // a1 is the square of the rook; d4 the square of the knight.
    expect(
      inventedMove("La tour a1 tombe, le cavalier d4 reste.", allowed),
    ).toBeNull();
  });

  it("rejects a move absent from the facts", () => {
    expect(inventedMove("Il fallait jouer Tb1.", allowed)).toBe("Tb1");
  });

  it("rejects a square absent from the facts", () => {
    expect(inventedMove("Le pion h5 était plus fort.", allowed)).toBe("h5");
  });

  it("rejects English notation, even for a move of the facts", () => {
    // Nb3 is the English for Cb3; Ra4 reads as a king move in French.
    expect(inventedMove("Nb3 forks the king.", allowed)).toBe("Nb3");
    expect(inventedMove("Ra4 was best.", allowed)).toBe("Ra4");
  });
});

describe("completePart", () => {
  it("keeps the text up to the last white space", () => {
    expect(completePart("Ton coup Cf")).toBe("Ton coup");
    expect(completePart("Ton coup Cf3 ")).toBe("Ton coup Cf3");
    expect(completePart("Ton")).toBe("");
  });
});

describe("isValidAnswer", () => {
  it("rejects an empty answer", () => {
    expect(isValidAnswer("  \n", allowed)).toBe(false);
  });

  it("accepts an answer citing only the facts", () => {
    expect(isValidAnswer("Ta4 gagnait le cavalier d4.", allowed)).toBe(true);
  });
});
