import { useEffect, useRef } from "react";
import {
  isTextEntry,
  NAVIGATION_KEYS,
  type NavigationAction,
} from "./navigation.ts";

/**
 * Keyboard navigation of the analysis page (docs/UI.md §4): ← → Home End,
 * ignored in input fields, with a modifier key, or when a component (the
 * tabs) has already handled the key.
 */
export function useNavigationKeys(
  enabled: boolean,
  onNavigate: (action: NavigationAction) => void,
): void {
  const handlerRef = useRef(onNavigate);

  useEffect(() => {
    handlerRef.current = onNavigate;
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      const action = NAVIGATION_KEYS[event.key];
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        action === undefined ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isTextEntry(target)
      ) {
        return;
      }
      event.preventDefault();
      handlerRef.current(action);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
}
