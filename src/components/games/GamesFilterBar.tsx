import { useId } from "react";
import { fr } from "../../i18n/fr.ts";
import {
  TIME_CLASSES,
  type Platform,
  type TimeClass,
} from "../../services/db/schema.ts";
import { Button } from "../common/Button.tsx";
import {
  hasFilters,
  NO_FILTERS,
  type GameFilterValues,
  type Outcome,
} from "./gameFilters.ts";
import styles from "./GamesFilterBar.module.css";

const labels = fr.pages.games;
const filterLabels = labels.filters;

const PLATFORMS: readonly Platform[] = ["chesscom", "lichess", "pgn", "bot"];
const OUTCOMES: readonly Outcome[] = ["win", "draw", "loss"];

/** Empty select value standing for « Toutes » / « Tous ». */
const ALL = "";

interface GamesFilterBarProps {
  filters: GameFilterValues;
  onChange: (filters: GameFilterValues) => void;
  /** Number of games matching the filters. */
  count: number;
}

/** Filter bar of the games page (docs/UI.md §5, decisions I6 to I9). */
export function GamesFilterBar({
  filters,
  onChange,
  count,
}: GamesFilterBarProps) {
  const ids = {
    platform: useId(),
    timeClass: useId(),
    outcome: useId(),
    from: useId(),
    to: useId(),
  };
  const set = <K extends keyof GameFilterValues>(
    key: K,
    value: GameFilterValues[K],
  ) => onChange({ ...filters, [key]: value });
  const orNull = <T extends string>(value: string) =>
    value === ALL ? null : (value as T);

  return (
    <div className={styles.bar} role="group" aria-label={filterLabels.label}>
      <span className={styles.field}>
        <label htmlFor={ids.platform}>{filterLabels.platform}</label>
        <select
          id={ids.platform}
          value={filters.platform ?? ALL}
          onChange={(event) =>
            set("platform", orNull<Platform>(event.target.value))
          }
        >
          <option value={ALL}>{filterLabels.allPlatforms}</option>
          {PLATFORMS.map((platform) => (
            <option key={platform} value={platform}>
              {labels.platforms[platform]}
            </option>
          ))}
        </select>
      </span>
      <span className={styles.field}>
        <label htmlFor={ids.timeClass}>{filterLabels.timeClass}</label>
        <select
          id={ids.timeClass}
          value={filters.timeClass ?? ALL}
          onChange={(event) =>
            set("timeClass", orNull<TimeClass>(event.target.value))
          }
        >
          <option value={ALL}>{filterLabels.allTimeClasses}</option>
          {TIME_CLASSES.map((timeClass) => (
            <option key={timeClass} value={timeClass}>
              {labels.timeClasses[timeClass]}
            </option>
          ))}
        </select>
      </span>
      <span className={styles.field}>
        <label htmlFor={ids.outcome}>{filterLabels.result}</label>
        <select
          id={ids.outcome}
          value={filters.outcome ?? ALL}
          onChange={(event) =>
            set("outcome", orNull<Outcome>(event.target.value))
          }
        >
          <option value={ALL}>{filterLabels.allResults}</option>
          {OUTCOMES.map((outcome) => (
            <option key={outcome} value={outcome}>
              {filterLabels.outcomes[outcome]}
            </option>
          ))}
        </select>
      </span>
      <span className={styles.field}>
        <label htmlFor={ids.from}>{filterLabels.from}</label>
        <input
          id={ids.from}
          type="date"
          value={filters.from ?? ""}
          max={filters.to ?? undefined}
          onChange={(event) => set("from", event.target.value || null)}
        />
      </span>
      <span className={styles.field}>
        <label htmlFor={ids.to}>{filterLabels.to}</label>
        <input
          id={ids.to}
          type="date"
          value={filters.to ?? ""}
          min={filters.from ?? undefined}
          onChange={(event) => set("to", event.target.value || null)}
        />
      </span>
      <div className={styles.end}>
        <span className={styles.count} role="status">
          {filterLabels.count(count)}
        </span>
        <Button
          variant="tertiary"
          disabled={!hasFilters(filters)}
          onClick={() => onChange(NO_FILTERS)}
        >
          {filterLabels.reset}
        </Button>
      </div>
    </div>
  );
}
