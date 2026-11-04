import { useEffect } from "react";
import { useBlocker } from "react-router";

export interface LeaveGuard {
  /** A navigation away from the page waits for a confirmation. */
  blocked: boolean;
  /** Goes on with the navigation. */
  proceed(): void;
  /** Cancels the navigation. */
  stay(): void;
}

/**
 * While `active`, holds the navigations to another page for a confirmation
 * (decision J13). Reloading or closing the tab shows the browser's own
 * dialog, whose text cannot be changed.
 */
export function useLeaveGuard(active: boolean): LeaveGuard {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      active && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!active) {
      return;
    }
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [active]);

  return {
    blocked: blocker.state === "blocked",
    proceed: () => {
      if (blocker.state === "blocked") {
        blocker.proceed();
      }
    },
    stay: () => {
      if (blocker.state === "blocked") {
        blocker.reset();
      }
    },
  };
}
