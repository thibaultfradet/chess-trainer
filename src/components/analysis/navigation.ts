// Move navigation of the analysis page, docs/UI.md §4: buttons ⏮ ◀ ▶ ⏭ and
// the keys ← → Home End. Positions are plies: 0 is the initial position,
// `lastPly` the final one.

export type NavigationAction = "first" | "previous" | "next" | "last";

/** Keyboard shortcuts, by `KeyboardEvent.key`. */
export const NAVIGATION_KEYS: Readonly<Record<string, NavigationAction>> = {
  ArrowLeft: "previous",
  ArrowRight: "next",
  Home: "first",
  End: "last",
};

/** Position reached by an action, kept within the game. */
export function navigationTarget(
  action: NavigationAction,
  ply: number,
  lastPly: number,
): number {
  switch (action) {
    case "first":
      return 0;
    case "previous":
      return Math.max(0, ply - 1);
    case "next":
      return Math.min(lastPly, ply + 1);
    case "last":
      return lastPly;
  }
}

/** Whether an action moves away from the current position. */
export function canNavigate(
  action: NavigationAction,
  ply: number,
  lastPly: number,
): boolean {
  return navigationTarget(action, ply, lastPly) !== ply;
}

/** The part of an element read by `isTextEntry`. */
export interface FocusTarget {
  tagName?: string;
  isContentEditable?: boolean;
}

const TEXT_ENTRY_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/**
 * Whether keyboard events come from an input field, where the navigation
 * keys keep their usual meaning.
 */
export function isTextEntry(target: FocusTarget | null): boolean {
  return (
    target !== null &&
    (target.isContentEditable === true ||
      TEXT_ENTRY_TAGS.has(target.tagName?.toUpperCase() ?? ""))
  );
}
