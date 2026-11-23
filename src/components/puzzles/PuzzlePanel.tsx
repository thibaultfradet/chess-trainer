import { useState } from "react";
import { fr } from "../../i18n/fr.ts";
import { puzzleStore } from "../../stores/puzzleStore.ts";
import { Tabs, type TabItem } from "../common/Tabs.tsx";
import { PuzzleHistory } from "./PuzzleHistory.tsx";
import styles from "./PuzzlePanel.module.css";
import { PuzzleTab } from "./PuzzleTab.tsx";

type PuzzleTabKey = "puzzle" | "history";

const TABS: readonly TabItem<PuzzleTabKey>[] = [
  { key: "puzzle", label: fr.pages.puzzles.tabs.puzzle },
  { key: "history", label: fr.pages.puzzles.tabs.history },
];

// Right panel of the puzzles page (docs/PUZZLES.md §4): « Problème » and
// « Historique » tabs.
export function PuzzlePanel() {
  const [active, setActive] = useState<PuzzleTabKey>("puzzle");
  return (
    <div className={styles.panel}>
      <Tabs
        items={TABS}
        active={active}
        onChange={setActive}
        className={styles.tabs}
        panelClassName={styles.tabPanel}
      >
        <div className={styles.content}>
          {active === "puzzle" ? (
            <PuzzleTab />
          ) : (
            <PuzzleHistory
              onReplay={(id) => {
                puzzleStore.getState().replayPuzzle(id);
                setActive("puzzle");
              }}
            />
          )}
        </div>
      </Tabs>
    </div>
  );
}
