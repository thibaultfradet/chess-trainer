import { useRef, type KeyboardEvent } from "react";
import { BOT_TIERS, type BotTier } from "../../domain/play/tiers.ts";
import { tierOptionLabel } from "./playView.ts";
import styles from "./TierList.module.css";

export interface TierListProps {
  value: BotTier;
  onChange(tier: BotTier): void;
  /** Id of the element labelling the list. */
  labelledBy: string;
}

// The nine tiers of the bot, docs/UI.md §6 and decision J1: a vertical
// radio group (WAI-ARIA pattern, arrow keys between tiers).
export function TierList({ value, onChange, labelledBy }: TierListProps) {
  const refs = useRef(new Map<BotTier, HTMLButtonElement>());

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = {
      ArrowDown: 1,
      ArrowRight: 1,
      ArrowUp: -1,
      ArrowLeft: -1,
    }[event.key];
    if (step === undefined) {
      return;
    }
    event.preventDefault();
    const index = BOT_TIERS.indexOf(value);
    const next =
      BOT_TIERS[(index + step + BOT_TIERS.length) % BOT_TIERS.length];
    if (next) {
      onChange(next);
      refs.current.get(next)?.focus();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={styles.list}
      onKeyDown={handleKeyDown}
    >
      {BOT_TIERS.map((tier) => {
        const checked = tier === value;
        return (
          <button
            key={tier}
            ref={(element) => {
              if (element) {
                refs.current.set(tier, element);
              } else {
                refs.current.delete(tier);
              }
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            className={styles.tier}
            onClick={() => onChange(tier)}
          >
            {tierOptionLabel(tier)}
          </button>
        );
      })}
    </div>
  );
}
