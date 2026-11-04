import { describe, expect, it } from "vitest";
import { undoPlies } from "./undo.ts";

describe("undoPlies", () => {
  it("takes back the bot's answer and the user's move", () => {
    // 1. e4 e5, White to move.
    expect(undoPlies("white", "white", 2)).toBe(2);
    // 1. e4 e5 2. Nf3, Black to move.
    expect(undoPlies("black", "black", 3)).toBe(2);
  });

  it("takes back only the user's move while the bot is thinking", () => {
    expect(undoPlies("black", "white", 1)).toBe(1);
    expect(undoPlies("white", "black", 2)).toBe(1);
  });

  it("has nothing to undo before the user's first move", () => {
    expect(undoPlies("white", "white", 0)).toBe(0);
    // The bot plays White and has not moved yet, or has just moved.
    expect(undoPlies("white", "black", 0)).toBe(0);
    expect(undoPlies("black", "black", 1)).toBe(0);
  });
});
