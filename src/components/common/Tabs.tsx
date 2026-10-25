import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import styles from "./Tabs.module.css";

export interface TabItem<K extends string> {
  key: K;
  label: string;
  /** Visible but not selectable, with an optional note under the label. */
  disabled?: boolean;
  note?: string;
}

interface TabsProps<K extends string> {
  items: readonly TabItem<K>[];
  active: K;
  onChange: (key: K) => void;
  /** Content of the active tab. */
  children: ReactNode;
}

/** Accessible tabs (WAI-ARIA tab pattern, arrow keys between tabs). */
export function Tabs<K extends string>({
  items,
  active,
  onChange,
  children,
}: TabsProps<K>) {
  const baseId = useId();
  const tabRefs = useRef(new Map<K, HTMLButtonElement>());
  const enabled = items.filter((item) => !item.disabled);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step === undefined || enabled.length === 0) {
      return;
    }
    event.preventDefault();
    const index = enabled.findIndex((item) => item.key === active);
    const next = enabled[(index + step + enabled.length) % enabled.length];
    if (next) {
      onChange(next.key);
      tabRefs.current.get(next.key)?.focus();
    }
  };

  return (
    <div>
      <div className={styles.list} role="tablist" onKeyDown={handleKeyDown}>
        {items.map((item) => {
          const selected = item.key === active;
          return (
            <button
              key={item.key}
              ref={(node) => {
                if (node) {
                  tabRefs.current.set(item.key, node);
                } else {
                  tabRefs.current.delete(item.key);
                }
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.key}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              disabled={item.disabled}
              className={styles.tab}
              onClick={() => onChange(item.key)}
            >
              {item.label}
              {item.note && <span className={styles.note}>{item.note}</span>}
            </button>
          );
        })}
      </div>
      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${active}`}
        className={styles.panel}
      >
        {children}
      </div>
    </div>
  );
}
