import { useLiveQuery } from "dexie-react-hooks";
import {
  useEffect,
  useId,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useOllamaModels, type OllamaModels } from "../app/useOllamaModels.ts";
import { Button } from "../components/common/Button.tsx";
import { SegmentedControl } from "../components/common/SegmentedControl.tsx";
import { fr } from "../i18n/fr.ts";
import {
  ANALYSIS_DEPTHS,
  DEFAULT_ANALYSIS_DEPTH,
} from "../services/analysis/analyzeGame.ts";
import { coachModel } from "../services/coach/ollamaClient.ts";
import type { Usernames } from "../services/db/schema.ts";
import { settingsRepo } from "../services/db/settingsRepo.ts";
import { loadUsernames, saveUsernames } from "../services/import/usernames.ts";
import styles from "./SettingsPage.module.css";

const labels = fr.pages.settings;

/** Time a « … enregistré(s) » confirmation stays visible, in ms. */
const SAVED_NOTICE_MS = 3000;

const DEPTH_OPTIONS = ANALYSIS_DEPTHS.map((depth) => ({
  value: depth as number,
  label: String(depth),
}));

/** Saved confirmation flag, cleared after `SAVED_NOTICE_MS`. */
function useSavedNotice() {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) {
      return;
    }
    const timer = window.setTimeout(() => setSaved(false), SAVED_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [saved]);
  return [saved, setSaved] as const;
}

// Settings page, docs/UI.md §7: usernames, analysis depth and coach model.
export function SettingsPage() {
  const usernames = useLiveQuery(() => loadUsernames(), []);
  const depth = useLiveQuery(
    async () =>
      (await settingsRepo.get("analysisDepth")) ?? DEFAULT_ANALYSIS_DEPTH,
    [],
  );
  // Wrapped: undefined while loading, `{ model: undefined }` when unset.
  const savedModel = useLiveQuery(
    async () => ({ model: await settingsRepo.get("coachModel") }),
    [],
  );
  const ollama = useOllamaModels();

  return (
    <div className={styles.page}>
      <h1>{labels.title}</h1>
      {usernames !== undefined && <UsernamesForm initial={usernames} />}
      {depth !== undefined && <AnalysisSettings depth={depth} />}
      {ollama !== undefined && savedModel !== undefined && (
        <CoachSettings ollama={ollama} savedModel={savedModel.model} />
      )}
    </div>
  );
}

// Coach section, docs/UI.md decisions K6 to K8: Ollama status, then the
// model list, saved on change.
function CoachSettings({
  ollama,
  savedModel,
}: {
  ollama: OllamaModels;
  savedModel: string | undefined;
}) {
  const [saved, setSaved] = useSavedNotice();
  const selectId = useId();
  const model = coachModel(savedModel, ollama.models);

  const handleChange = async (event: ChangeEvent<HTMLSelectElement>) => {
    setSaved(false);
    await settingsRepo.set("coachModel", event.target.value);
    setSaved(true);
  };

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{labels.coach.title}</h2>
      <p className={styles.status} role="status">
        <span
          className={
            ollama.online ? `${styles.dot} ${styles.online}` : styles.dot
          }
          aria-hidden="true"
        />
        {ollama.online ? fr.coachStatus.online : fr.coachStatus.offline}
      </p>
      {ollama.online && model === null && (
        <p>
          {labels.coach.noModel.before}
          <code>{labels.coach.noModel.command}</code>
          {labels.coach.noModel.after}
        </p>
      )}
      {ollama.online && model !== null && (
        <div className={`${styles.form} ${styles.wide}`}>
          <label htmlFor={selectId}>{labels.coach.model}</label>
          <div className={styles.actions}>
            <select
              id={selectId}
              value={model}
              onChange={(event) => void handleChange(event)}
            >
              {ollama.models.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <span className={styles.saved} role="status">
              {saved ? labels.coach.saved : ""}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

function AnalysisSettings({ depth }: { depth: number }) {
  const [saved, setSaved] = useSavedNotice();
  const labelId = useId();
  const hintId = useId();

  const handleChange = async (value: number) => {
    setSaved(false);
    await settingsRepo.set("analysisDepth", value);
    setSaved(true);
  };

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{labels.analysis.title}</h2>
      <div className={`${styles.form} ${styles.wide}`}>
        <span id={labelId} className={styles.label}>
          {labels.analysis.depth}
        </span>
        <div className={styles.actions}>
          <SegmentedControl
            options={DEPTH_OPTIONS}
            value={depth}
            onChange={(value) => void handleChange(value)}
            labelledBy={labelId}
            describedBy={hintId}
          />
          <span className={styles.saved} role="status">
            {saved ? labels.analysis.saved : ""}
          </span>
        </div>
        <p id={hintId} className={styles.hint}>
          {labels.analysis.depthHint}
        </p>
      </div>
    </section>
  );
}

function UsernamesForm({ initial }: { initial: Usernames }) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useSavedNotice();
  const chesscomId = useId();
  const lichessId = useId();

  const update = (key: keyof Usernames, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      setValues(await saveUsernames(values));
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{labels.usernames.title}</h2>
      <form className={styles.form} onSubmit={handleSubmit}>
        <label htmlFor={chesscomId}>{labels.usernames.chesscom}</label>
        <input
          id={chesscomId}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={values.chesscom}
          onChange={(event) => update("chesscom", event.target.value)}
        />
        <label htmlFor={lichessId}>{labels.usernames.lichess}</label>
        <input
          id={lichessId}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={values.lichess}
          onChange={(event) => update("lichess", event.target.value)}
        />
        <div className={styles.actions}>
          <Button type="submit" disabled={saving}>
            {labels.usernames.save}
          </Button>
          <span className={styles.saved} role="status">
            {saved ? labels.usernames.saved : ""}
          </span>
        </div>
      </form>
    </section>
  );
}
