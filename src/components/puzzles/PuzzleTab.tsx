import { useId } from "react";
import { displayedRating, ratingChange } from "../../domain/puzzles/rating.ts";
import { PUZZLE_DIFFICULTIES } from "../../domain/puzzles/selection.ts";
import { isPuzzleTheme } from "../../domain/puzzles/themes.ts";
import { puzzleGameUrl } from "../../domain/puzzles/dataset.ts";
import { fr } from "../../i18n/fr.ts";
import {
  boardFen,
  puzzleSolver,
  puzzleStore,
  usePuzzleStore,
} from "../../stores/puzzleStore.ts";
import { Button } from "../common/Button.tsx";
import { SegmentedControl } from "../common/SegmentedControl.tsx";
import { PlayIcon } from "../play/PlayIcon.tsx";
import styles from "./PuzzleTab.module.css";
import {
  bestMoveText,
  formatRating,
  isGameOver,
  statusText,
  themeOptionGroups,
} from "./puzzleView.ts";

const labels = fr.pages.puzzles;

const DIFFICULTY_OPTIONS = PUZZLE_DIFFICULTIES.map((value) => ({
  value,
  label: labels.difficulties[value],
}));

const THEME_GROUPS = themeOptionGroups();

/** Value of the « Tous les thèmes » option. */
const ALL_THEMES = "";

// « Problème » tab of the puzzles page (docs/PUZZLES.md §4): rating,
// difficulty and theme, then the puzzle, its result or its analysis.
export function PuzzleTab() {
  const data = usePuzzleStore((state) => state.data);
  const rating = usePuzzleStore((state) => state.rating);
  const difficulty = usePuzzleStore((state) => state.difficulty);
  const theme = usePuzzleStore((state) => state.theme);
  const analysis = usePuzzleStore((state) => state.analysis);
  const { setDifficulty, setTheme } = puzzleStore.getState();
  const difficultyId = useId();
  const themeId = useId();

  return (
    <div className={styles.tab}>
      <div className={styles.rating}>
        <span className={styles.ratingLabel}>{labels.rating}</span>
        <span className={styles.ratingValue}>
          {formatRating(displayedRating(rating))}
        </span>
      </div>
      <div className={styles.field}>
        <span id={difficultyId} className={styles.label}>
          {labels.difficulty}
        </span>
        <SegmentedControl
          options={DIFFICULTY_OPTIONS}
          value={difficulty}
          onChange={setDifficulty}
          labelledBy={difficultyId}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor={themeId} className={styles.label}>
          {labels.theme}
        </label>
        <select
          id={themeId}
          className={styles.select}
          value={theme ?? ALL_THEMES}
          onChange={(event) => {
            const value = event.target.value;
            setTheme(isPuzzleTheme(value) ? value : null);
          }}
        >
          <option value={ALL_THEMES}>{labels.allThemes}</option>
          {THEME_GROUPS.map((group) => (
            <optgroup key={group.group} label={group.label}>
              {group.themes.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className={styles.body}>
        {data === "importing" && <ImportProgress />}
        {data === "error" && <LoadError />}
        {data === "ready" &&
          (analysis ? <AnalysisSection /> : <PuzzleSection />)}
      </div>
    </div>
  );
}

function ImportProgress() {
  const done = usePuzzleStore((state) => state.importDone);
  const total = usePuzzleStore((state) => state.importTotal);
  const percent = total > 0 ? Math.floor((done / total) * 100) : 0;
  return (
    <div className={styles.section}>
      <p className={styles.text}>
        {labels.importing} {labels.importProgress(percent)}
      </p>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={labels.importing}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className={styles.fill} style={{ width: `${percent}%` }} />
      </div>
      <p className={styles.muted}>{labels.importNote}</p>
    </div>
  );
}

function LoadError() {
  return (
    <div className={styles.section}>
      <p className={styles.text} role="alert">
        {labels.loadError}
      </p>
      <Button
        variant="secondary"
        onClick={() => void puzzleStore.getState().init()}
      >
        {labels.retry}
      </Button>
    </div>
  );
}

function PuzzleSection() {
  const phase = usePuzzleStore((state) => state.phase);
  const ply = usePuzzleStore((state) => state.ply);
  const solver = usePuzzleStore(puzzleSolver);
  const hintStep = usePuzzleStore((state) => state.hintStep);
  const { hint, showSolution, flip } = puzzleStore.getState();

  if (phase === "searching") {
    return <p className={styles.muted}>{labels.searching}</p>;
  }
  if (phase === "empty") {
    return <p className={styles.text}>{labels.empty}</p>;
  }
  if (phase === "done") {
    return <PuzzleResult />;
  }
  const message = solver && statusText(phase, ply, solver);
  return (
    <div className={styles.section}>
      {message && (
        <p
          className={
            phase === "wrong"
              ? `${styles.status} ${styles.wrong}`
              : styles.status
          }
          role="status"
        >
          {message}
        </p>
      )}
      <div className={styles.row}>
        <Button
          variant="secondary"
          className={styles.grow}
          disabled={phase !== "solving" || hintStep === 2}
          onClick={hint}
        >
          {labels.hint}
        </Button>
        <Button
          variant="secondary"
          className={styles.grow}
          disabled={phase === "showing" || ply === 0}
          onClick={showSolution}
        >
          {labels.showSolution}
        </Button>
        <FlipButton onClick={flip} />
      </div>
    </div>
  );
}

function PuzzleResult() {
  const puzzle = usePuzzleStore((state) => state.puzzle);
  const outcome = usePuzzleStore((state) => state.outcome);
  const replay = usePuzzleStore((state) => state.replay);
  const update = usePuzzleStore((state) => state.ratingUpdate);
  const { next, startAnalysis, flip } = puzzleStore.getState();
  if (!puzzle) {
    return null;
  }
  const success = outcome === "success";
  const change = update ? ratingChange(update.before, update.after) : null;
  return (
    <div className={styles.section}>
      <div className={styles.result}>
        <p className={success ? styles.solved : styles.failed}>
          {success ? labels.solved : labels.failed}
        </p>
        {change !== null && (
          <span
            className={
              change > 0 ? styles.gain : change < 0 ? styles.loss : styles.muted
            }
          >
            {labels.ratingChange(change)}
          </span>
        )}
      </div>
      {replay && <p className={styles.muted}>{labels.replayNote}</p>}
      <p className={styles.muted}>{labels.puzzleRating(puzzle.rating)}</p>
      {puzzle.themes.length > 0 && (
        <ul className={styles.themes}>
          {puzzle.themes.map((theme) => (
            <li key={theme} className={styles.chip}>
              {labels.themes[theme]}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.stack}>
        <Button onClick={next}>{labels.next}</Button>
        <div className={styles.row}>
          <Button
            variant="secondary"
            className={styles.grow}
            onClick={startAnalysis}
          >
            {labels.analyse}
          </Button>
          <FlipButton onClick={flip} />
        </div>
        <a
          className={styles.link}
          href={puzzleGameUrl(puzzle)}
          target="_blank"
          rel="noreferrer"
        >
          {labels.viewGame}
        </a>
      </div>
    </div>
  );
}

function AnalysisSection() {
  const analysis = usePuzzleStore((state) => state.analysis);
  const fen = usePuzzleStore(boardFen);
  const { undoAnalysisMove, stopAnalysis, flip } = puzzleStore.getState();
  if (!analysis) {
    return null;
  }
  const best = bestMoveText(analysis.evaluation, fen);
  const gameOver = isGameOver(fen);
  return (
    <div className={styles.section}>
      <p className={styles.heading}>{labels.analysis.title}</p>
      <p className={styles.text} role="status">
        {analysis.engineError
          ? labels.analysis.engineError
          : gameOver
            ? labels.analysis.gameOver
            : (best ?? labels.analysis.thinking)}
      </p>
      <div className={styles.stack}>
        <div className={styles.row}>
          <Button
            variant="secondary"
            className={styles.grow}
            disabled={analysis.moves.length === 0}
            onClick={undoAnalysisMove}
          >
            {labels.analysis.undo}
          </Button>
          <FlipButton onClick={flip} />
        </div>
        <Button variant="secondary" onClick={stopAnalysis}>
          {labels.analysis.back}
        </Button>
      </div>
    </div>
  );
}

function FlipButton({ onClick }: { onClick(): void }) {
  return (
    <button
      type="button"
      className={styles.iconButton}
      title={labels.flip}
      aria-label={labels.flip}
      onClick={onClick}
    >
      <PlayIcon name="flip" />
    </button>
  );
}
