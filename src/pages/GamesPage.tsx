import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Button } from "../components/common/Button.tsx";
import { GamesTable } from "../components/games/GamesTable.tsx";
import { ImportModal } from "../components/games/ImportModal.tsx";
import { fr } from "../i18n/fr.ts";
import { gamesRepo } from "../services/db/gamesRepo.ts";
import styles from "./GamesPage.module.css";

const labels = fr.pages.games;

// Games page, docs/UI.md §5. Filters come with the API import (track A).
export function GamesPage() {
  const [importOpen, setImportOpen] = useState(false);
  const games = useLiveQuery(() => gamesRepo.list(), []);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>{labels.title}</h1>
        <Button onClick={() => setImportOpen(true)}>{labels.import}</Button>
      </header>
      {games !== undefined &&
        (games.length === 0 ? (
          <p className={styles.empty}>{labels.empty}</p>
        ) : (
          <GamesTable games={games} />
        ))}
      {importOpen && <ImportModal onClose={() => setImportOpen(false)} />}
    </div>
  );
}
