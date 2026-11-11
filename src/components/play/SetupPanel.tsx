import { useId } from "react";
import { TIME_CONTROLS } from "../../domain/play/clock.ts";
import { fr } from "../../i18n/fr.ts";
import type { PlayColorChoice } from "../../services/db/schema.ts";
import { playStore, usePlayStore } from "../../stores/playStore.ts";
import { Button } from "../common/Button.tsx";
import {
  SegmentedControl,
  type SegmentedOption,
} from "../common/SegmentedControl.tsx";
import styles from "./SetupPanel.module.css";
import { TierList } from "./TierList.tsx";

const labels = fr.pages.play;

const COLOR_OPTIONS: readonly SegmentedOption<PlayColorChoice>[] = (
  ["white", "random", "black"] as const
).map((color) => ({ value: color, label: labels.colors[color] }));

const TIME_CONTROL_OPTIONS = TIME_CONTROLS.map((id) => ({
  value: id,
  label: labels.timeControls[id],
}));

// Right panel before a game, docs/UI.md §6 and decision J1: tier, color,
// time control, then « Jouer ». Every choice is saved at once.
export function SetupPanel() {
  const setup = usePlayStore((state) => state.setup);
  const { setSetup, start } = playStore.getState();
  const tierId = useId();
  const colorId = useId();
  const timeControlId = useId();

  return (
    <div className={styles.setup}>
      <div className={styles.content}>
        <section className={styles.section}>
          <h2 id={tierId} className={styles.heading}>
            {labels.setup.tier}
          </h2>
          <TierList
            value={setup.tier}
            onChange={(tier) => setSetup({ tier })}
            labelledBy={tierId}
          />
          <p className={styles.legend}>{labels.tierLegend}</p>
        </section>
        <section className={styles.section}>
          <h2 id={colorId} className={styles.heading}>
            {labels.setup.color}
          </h2>
          <SegmentedControl
            options={COLOR_OPTIONS}
            value={setup.color}
            onChange={(color) => setSetup({ color })}
            labelledBy={colorId}
            columns={3}
          />
        </section>
        <section className={styles.section}>
          <h2 id={timeControlId} className={styles.heading}>
            {labels.setup.timeControl}
          </h2>
          <SegmentedControl
            options={TIME_CONTROL_OPTIONS}
            value={setup.timeControl}
            onChange={(timeControl) => setSetup({ timeControl })}
            labelledBy={timeControlId}
            columns={3}
          />
        </section>
      </div>
      <div className={styles.footer}>
        <Button className={styles.play} onClick={start}>
          {labels.start}
        </Button>
      </div>
    </div>
  );
}
