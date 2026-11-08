import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "../components/common/Button.tsx";
import {
  filterGames,
  filterParams,
  PAGE_SIZE,
  parseFilterParams,
  type GameFilterValues,
} from "../components/games/gameFilters.ts";
import { GamesFilterBar } from "../components/games/GamesFilterBar.tsx";
import { GamesTable } from "../components/games/GamesTable.tsx";
import { ImportModal } from "../components/games/ImportModal.tsx";
import { ALGO_VERSION } from "../domain/classify.ts";
import { fr } from "../i18n/fr.ts";
import { DEFAULT_ANALYSIS_DEPTH } from "../services/analysis/analyzeGame.ts";
import { analysesRepo } from "../services/db/analysesRepo.ts";
import { gamesRepo } from "../services/db/gamesRepo.ts";
import { settingsRepo } from "../services/db/settingsRepo.ts";
import styles from "./GamesPage.module.css";

const labels = fr.pages.games;

// Games page, docs/UI.md §5: filters kept in the URL, 50 games at a time.
export function GamesPage() {
  const [importOpen, setImportOpen] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [searchParams, setSearchParams] = useSearchParams();
  const games = useLiveQuery(() => gamesRepo.list(), []);
  // Only an analysis at the depth of the settings is shown (docs/ANALYSIS.md
  // decision B5).
  const accuracies = useLiveQuery(
    async () =>
      analysesRepo.accuracies(
        (await settingsRepo.get("analysisDepth")) ?? DEFAULT_ANALYSIS_DEPTH,
        ALGO_VERSION,
      ),
    [],
  );
  const filters = useMemo(
    () => parseFilterParams(searchParams),
    [searchParams],
  );
  const filtered = useMemo(
    () => (games === undefined ? [] : filterGames(games, filters)),
    [games, filters],
  );

  const changeFilters = (next: GameFilterValues) => {
    setSearchParams(filterParams(next), { replace: true });
    setShown(PAGE_SIZE);
  };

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
          <>
            <GamesFilterBar
              filters={filters}
              onChange={changeFilters}
              count={filtered.length}
            />
            {filtered.length === 0 ? (
              <p className={styles.empty}>{labels.filters.noMatch}</p>
            ) : (
              <GamesTable
                games={filtered.slice(0, shown)}
                accuracies={accuracies ?? new Map()}
              />
            )}
            {filtered.length > shown && (
              <div className={styles.more}>
                <Button
                  variant="secondary"
                  onClick={() => setShown((count) => count + PAGE_SIZE)}
                >
                  {labels.showMore}
                </Button>
              </div>
            )}
          </>
        ))}
      {importOpen && <ImportModal onClose={() => setImportOpen(false)} />}
    </div>
  );
}
