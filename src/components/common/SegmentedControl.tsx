import { useRef, type KeyboardEvent } from "react";
import styles from "./SegmentedControl.module.css";

export interface SegmentedOption<V extends string | number> {
  value: V;
  label: string;
}

interface SegmentedControlProps<V extends string | number> {
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange: (value: V) => void;
  /** Id of the element labelling the group. */
  labelledBy: string;
  /** Id of an element describing the group. */
  describedBy?: string;
  /** Lays the options out on a full-width grid of this many columns. */
  columns?: number;
}

/**
 * Joined buttons choosing one value (WAI-ARIA radio group pattern, arrow
 * keys between options).
 */
export function SegmentedControl<V extends string | number>({
  options,
  value,
  onChange,
  labelledBy,
  describedBy,
  columns,
}: SegmentedControlProps<V>) {
  const refs = useRef(new Map<V, HTMLButtonElement>());

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
    }[event.key];
    if (step === undefined || options.length === 0) {
      return;
    }
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + step + options.length) % options.length];
    if (next) {
      onChange(next.value);
      refs.current.get(next.value)?.focus();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={
        columns === undefined ? styles.group : `${styles.group} ${styles.grid}`
      }
      style={
        columns === undefined
          ? undefined
          : { gridTemplateColumns: `repeat(${columns}, 1fr)` }
      }
      onKeyDown={handleKeyDown}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(element) => {
              if (element) {
                refs.current.set(option.value, element);
              } else {
                refs.current.delete(option.value);
              }
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            className={styles.option}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
