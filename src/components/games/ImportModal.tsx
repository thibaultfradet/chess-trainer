import { useState, type FormEvent } from "react";
import { fr } from "../../i18n/fr.ts";
import {
  importPgnSources,
  type ImportSummary,
  type PgnSource,
} from "../../services/import/importGames.ts";
import { Button } from "../common/Button.tsx";
import { Modal } from "../common/Modal.tsx";
import { Tabs, type TabItem } from "../common/Tabs.tsx";
import { errorText, summaryText } from "./gameFormat.ts";
import styles from "./ImportModal.module.css";

const labels = fr.pages.games.importModal;

type ImportTab = "paste" | "file" | "api";

const TABS: readonly TabItem<ImportTab>[] = [
  { key: "paste", label: labels.tabs.paste },
  { key: "file", label: labels.tabs.file },
  // Chess.com and Lichess APIs: phase 3, track A.
  {
    key: "api",
    label: labels.tabs.api,
    disabled: true,
    note: labels.comingSoon,
  },
];

type Outcome =
  { kind: "done"; summary: ImportSummary } | { kind: "failed" } | null;

interface ImportModalProps {
  onClose: () => void;
}

/** Import of PGN games, pasted or from files. Mounted only while open. */
export function ImportModal({ onClose }: ImportModalProps) {
  const [tab, setTab] = useState<ImportTab>("paste");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);

  const canSubmit =
    !busy && (tab === "paste" ? text.trim() !== "" : files.length > 0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }
    setBusy(true);
    try {
      const sources: PgnSource[] =
        tab === "paste"
          ? [{ text, fileName: null }]
          : await Promise.all(
              files.map(async (file) => ({
                text: await file.text(),
                fileName: file.name,
              })),
            );
      setOutcome({ kind: "done", summary: await importPgnSources(sources) });
    } catch {
      setOutcome({ kind: "failed" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={labels.title} onClose={onClose}>
      <Tabs items={TABS} active={tab} onChange={setTab}>
        <form className={styles.form} onSubmit={handleSubmit}>
          {tab === "paste" ? (
            <textarea
              className={styles.textarea}
              aria-label={labels.tabs.paste}
              placeholder={labels.pastePlaceholder}
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              autoFocus
            />
          ) : (
            <input
              className={styles.file}
              type="file"
              accept=".pgn"
              multiple
              aria-label={labels.tabs.file}
              onChange={(event) =>
                setFiles(Array.from(event.target.files ?? []))
              }
            />
          )}
          <div className={styles.actions}>
            <Button type="submit" disabled={!canSubmit}>
              {labels.submit}
            </Button>
          </div>
        </form>
      </Tabs>
      {outcome && <ImportOutcome outcome={outcome} />}
    </Modal>
  );
}

function ImportOutcome({ outcome }: { outcome: NonNullable<Outcome> }) {
  if (outcome.kind === "failed") {
    return (
      <p className={styles.failed} role="alert">
        {labels.failed}
      </p>
    );
  }
  const { summary } = outcome;
  return (
    <div className={styles.summary} role="status">
      <p className={styles.summaryText}>{summaryText(summary)}</p>
      {summary.errors.length > 0 && (
        <ul className={styles.errors}>
          {summary.errors.map((error) => (
            <li key={`${error.fileName ?? ""}#${error.index}`}>
              {errorText(error)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
