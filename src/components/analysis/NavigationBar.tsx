import { fr } from "../../i18n/fr.ts";
import styles from "./NavigationBar.module.css";
import { canNavigate, type NavigationAction } from "./navigation.ts";

const labels = fr.pages.analysis.navigation;

type IconName = NavigationAction | "flip";

/** Icons drawn by us in a 24 x 24 box (decision R15). */
function Icon({ name }: { name: IconName }) {
  const filled = {
    first: "M5 5h2.5v14H5z M19 5v14L8.5 12z",
    previous: "M17 5v14L6 12z",
    next: "M7 5v14l11-7z",
    last: "M16.5 5H19v14h-2.5z M5 5v14l10.5-7z",
  } as const;
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden="true">
      {name === "flip" ? (
        // Anticlockwise open circle arrow (⟲).
        <path
          d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3 M4.5 4v4.5H9"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path d={filled[name]} fill="currentColor" />
      )}
    </svg>
  );
}

const ACTIONS: readonly NavigationAction[] = [
  "first",
  "previous",
  "next",
  "last",
];

export interface NavigationBarProps {
  ply: number;
  lastPly: number;
  onNavigate(action: NavigationAction): void;
  onFlip(): void;
}

// Navigation bar at the bottom of the panel, docs/UI.md §4 and decision
// R15: ⏮ ◀ ▶ ⏭, disabled at the ends of the game, then ⟲ on the right.
export function NavigationBar({
  ply,
  lastPly,
  onNavigate,
  onFlip,
}: NavigationBarProps) {
  return (
    <div className={styles.bar}>
      <div className={styles.moves}>
        {ACTIONS.map((action) => (
          <button
            key={action}
            type="button"
            className={styles.button}
            title={labels[action]}
            aria-label={labels[action]}
            disabled={!canNavigate(action, ply, lastPly)}
            onClick={() => onNavigate(action)}
          >
            <Icon name={action} />
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.button}
        title={labels.flip}
        aria-label={labels.flip}
        onClick={onFlip}
      >
        <Icon name="flip" />
      </button>
    </div>
  );
}
