import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { fr } from "../../i18n/fr.ts";
import type { Usernames } from "../../services/db/schema.ts";
import type {
  ApiImportProgress,
  ApiImportResult,
  ApiPlatform,
} from "../../services/import/apiImport.ts";
import {
  DEFAULT_IMPORT_PERIOD,
  IMPORT_PERIODS,
  lastSyncOf,
  syncGames,
  type ImportPeriod,
  type SyncMode,
} from "../../services/import/sync.ts";
import { loadUsernames } from "../../services/import/usernames.ts";
import { Button } from "../common/Button.tsx";
import {
  SegmentedControl,
  type SegmentedOption,
} from "../common/SegmentedControl.tsx";
import {
  apiEndText,
  apiProgressText,
  formatDateTime,
  rateLimitText,
} from "./gameFormat.ts";
import styles from "./ImportModal.module.css";
import { ImportSummaryView } from "./ImportSummaryView.tsx";

const labels = fr.pages.games.importModal;
const apiLabels = labels.api;

const PLATFORM_OPTIONS: readonly SegmentedOption<ApiPlatform>[] = [
  { value: "chesscom", label: fr.pages.games.platforms.chesscom },
  { value: "lichess", label: fr.pages.games.platforms.lichess },
];

const PERIOD_OPTIONS: readonly SegmentedOption<ImportPeriod>[] =
  IMPORT_PERIODS.map((period) => ({
    value: period,
    label: apiLabels.periods[period],
  }));

type RunState =
  | { kind: "idle" }
  | {
      kind: "running";
      progress: ApiImportProgress | null;
      rateLimited: boolean;
    }
  | { kind: "finished"; platform: ApiPlatform; result: ApiImportResult }
  | { kind: "failed" };

interface ApiImportFormProps {
  /** Lets the modal lock the other tabs during an import. */
  onRunningChange: (running: boolean) => void;
}

/**
 * « Chess.com / Lichess » tab of the import modal. Unmounting the form
 * (closing the modal) cancels a running import (docs/UI.md I5).
 */
export function ApiImportForm({ onRunningChange }: ApiImportFormProps) {
  const usernames = useLiveQuery(() => loadUsernames(), []);
  if (usernames === undefined) {
    return null;
  }
  return <LoadedForm usernames={usernames} onRunningChange={onRunningChange} />;
}

/** Chess.com, unless only the Lichess username is saved (docs/UI.md I4). */
function defaultPlatform(usernames: Usernames): ApiPlatform {
  return usernames.chesscom.trim() === "" && usernames.lichess.trim() !== ""
    ? "lichess"
    : "chesscom";
}

function LoadedForm({
  usernames,
  onRunningChange,
}: ApiImportFormProps & { usernames: Usernames }) {
  const [platform, setPlatform] = useState(() => defaultPlatform(usernames));
  const [username, setUsername] = useState(() => usernames[platform]);
  const [period, setPeriod] = useState<ImportPeriod>(DEFAULT_IMPORT_PERIOD);
  const [run, setRun] = useState<RunState>({ kind: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const platformLabelId = useId();
  const usernameId = useId();
  const periodLabelId = useId();

  const trimmed = username.trim();
  const lastSync = useLiveQuery(
    () => (trimmed === "" ? null : lastSyncOf(platform, trimmed)),
    [platform, trimmed],
  );
  const running = run.kind === "running";

  useEffect(() => () => controllerRef.current?.abort(), []);

  const changePlatform = (value: ApiPlatform) => {
    setPlatform(value);
    setUsername(usernames[value]);
  };

  const start = async (mode: SyncMode) => {
    if (trimmed === "" || running) {
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setRun({ kind: "running", progress: null, rateLimited: false });
    onRunningChange(true);
    try {
      const result = await syncGames({
        platform,
        username: trimmed,
        mode,
        signal: controller.signal,
        onProgress: (progress) =>
          setRun((current) =>
            current.kind === "running"
              ? { ...current, progress, rateLimited: false }
              : current,
          ),
        onRateLimited: () =>
          setRun((current) =>
            current.kind === "running"
              ? { ...current, rateLimited: true }
              : current,
          ),
      });
      setRun({ kind: "finished", platform, result });
    } catch {
      setRun({ kind: "failed" });
    } finally {
      controllerRef.current = null;
      onRunningChange(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void start({ kind: "period", period });
  };

  return (
    <>
      <form className={styles.form} onSubmit={handleSubmit}>
        <fieldset className={styles.fields} disabled={running}>
          <span id={platformLabelId} className={styles.fieldLabel}>
            {apiLabels.platform}
          </span>
          <SegmentedControl
            options={PLATFORM_OPTIONS}
            value={platform}
            onChange={changePlatform}
            labelledBy={platformLabelId}
          />
          <label htmlFor={usernameId} className={styles.fieldLabel}>
            {apiLabels.username}
          </label>
          <input
            id={usernameId}
            className={styles.input}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
          <span id={periodLabelId} className={styles.fieldLabel}>
            {apiLabels.period}
          </span>
          <SegmentedControl
            options={PERIOD_OPTIONS}
            value={period}
            onChange={setPeriod}
            labelledBy={periodLabelId}
          />
        </fieldset>
        {lastSync != null && (
          <p className={styles.hint}>
            {apiLabels.lastSync(formatDateTime(lastSync))}
          </p>
        )}
        <div className={styles.actions}>
          {run.kind === "running" ? (
            <>
              <span className={styles.progress} role="status">
                {run.rateLimited
                  ? rateLimitText(platform)
                  : apiProgressText(platform, run.progress)}
              </span>
              {/*
               * Distinct keys: the cancellation settles before the end of the
               * click, and a reused <button> turned into « Importer » would
               * submit the form again.
               */}
              <Button
                key="cancel"
                variant="secondary"
                onClick={() => controllerRef.current?.abort()}
              >
                {apiLabels.cancel}
              </Button>
            </>
          ) : (
            <>
              {lastSync != null && (
                <Button
                  key="update"
                  variant="secondary"
                  disabled={trimmed === ""}
                  onClick={() => void start({ kind: "update" })}
                >
                  {apiLabels.update}
                </Button>
              )}
              <Button key="submit" type="submit" disabled={trimmed === ""}>
                {labels.submit}
              </Button>
            </>
          )}
        </div>
      </form>
      {run.kind === "failed" && (
        <p className={styles.failed} role="alert">
          {labels.failed}
        </p>
      )}
      {run.kind === "finished" && (
        <ApiImportOutcome platform={run.platform} result={run.result} />
      )}
    </>
  );
}

/**
 * Summary of the import; after a cancellation, followed by « Import
 * annulé. » ; after a failure, the error then what was imported, if any.
 */
function ApiImportOutcome({
  platform,
  result,
}: {
  platform: ApiPlatform;
  result: ApiImportResult;
}) {
  const { summary, end } = result;
  const message = apiEndText(platform, end);
  if (end.kind === "failed") {
    const received =
      summary.added + summary.duplicates + summary.errors.length > 0;
    return (
      <div className={styles.summary}>
        <p className={styles.endError} role="alert">
          {message}
        </p>
        {received && <ImportSummaryView summary={summary} />}
      </div>
    );
  }
  return (
    <div className={styles.summary} role="status">
      <ImportSummaryView summary={summary} />
      {message !== null && <p className={styles.endNote}>{message}</p>}
    </div>
  );
}
