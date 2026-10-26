import { describe, expect, it } from "vitest";
import {
  canNavigate,
  isTextEntry,
  NAVIGATION_KEYS,
  navigationTarget,
} from "./navigation.ts";

describe("NAVIGATION_KEYS", () => {
  it("maps ← → Home End", () => {
    expect(NAVIGATION_KEYS).toEqual({
      ArrowLeft: "previous",
      ArrowRight: "next",
      Home: "first",
      End: "last",
    });
  });
});

describe("navigationTarget", () => {
  it("moves one ply back or forward", () => {
    expect(navigationTarget("previous", 5, 10)).toBe(4);
    expect(navigationTarget("next", 5, 10)).toBe(6);
  });

  it("jumps to the initial or the final position", () => {
    expect(navigationTarget("first", 5, 10)).toBe(0);
    expect(navigationTarget("last", 5, 10)).toBe(10);
  });

  it("stays within the game", () => {
    expect(navigationTarget("previous", 0, 10)).toBe(0);
    expect(navigationTarget("next", 10, 10)).toBe(10);
    expect(navigationTarget("first", 0, 10)).toBe(0);
    expect(navigationTarget("last", 10, 10)).toBe(10);
  });
});

describe("canNavigate", () => {
  it("disables going back from the initial position", () => {
    expect(canNavigate("first", 0, 10)).toBe(false);
    expect(canNavigate("previous", 0, 10)).toBe(false);
    expect(canNavigate("next", 0, 10)).toBe(true);
    expect(canNavigate("last", 0, 10)).toBe(true);
  });

  it("disables going forward from the final position", () => {
    expect(canNavigate("first", 10, 10)).toBe(true);
    expect(canNavigate("previous", 10, 10)).toBe(true);
    expect(canNavigate("next", 10, 10)).toBe(false);
    expect(canNavigate("last", 10, 10)).toBe(false);
  });

  it("enables everything in the middle of the game", () => {
    for (const action of ["first", "previous", "next", "last"] as const) {
      expect(canNavigate(action, 3, 10)).toBe(true);
    }
  });
});

describe("isTextEntry", () => {
  it("recognises input fields", () => {
    expect(isTextEntry({ tagName: "INPUT" })).toBe(true);
    expect(isTextEntry({ tagName: "TEXTAREA" })).toBe(true);
    expect(isTextEntry({ tagName: "SELECT" })).toBe(true);
    expect(isTextEntry({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("ignores other elements", () => {
    expect(isTextEntry(null)).toBe(false);
    expect(isTextEntry({ tagName: "BODY" })).toBe(false);
    expect(isTextEntry({ tagName: "BUTTON", isContentEditable: false })).toBe(
      false,
    );
    expect(isTextEntry({})).toBe(false);
  });
});
