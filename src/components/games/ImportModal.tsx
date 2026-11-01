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
import { ApiImportForm } from "./ApiImportForm.tsx";
import styles from "./ImportModal.module.css";
import { ImportSummaryView } from "./ImportSummaryView.tsx";

const labels = fr.pages.games.importModal;

type ImportTab = "paste" | "file" | "api";

const TABS: readonly TabItem<ImportTab>[] = [
  { key: "paste", label: labels.tabs.paste },
  { key: "file", label: labels.tabs.file },
  { key: "api", label: labels.tabs.api },
];

type Outcome =
  { kind: "done"; summary: ImportSummary } | { kind: "failed" } | null;

interface ImportModalProps {
  onClose: () => void;
}

/**
 * Import of games, pasted, from PGN files or from Chess.com and Lichess.
 * Mounted only while open.
 */
export function ImportModal({ onClose }: ImportModalProps) {
  const [tab, setTab] = useState<ImportTab>("paste");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [apiRunning, setApiRunning] = useState(false);

  // The other tabs are locked while an API import runs (docs/UI.md I5).
  const tabs = apiRunning
    ? TABS.map((item) => ({ ...item, disabled: item.key !== tab }))
    : TABS;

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
      <Tabs items={tabs} active={tab} onChange={setTab}>
        {tab === "api" ? (
          <ApiImportForm onRunningChange={setApiRunning} />
        ) : (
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
        )}
      </Tabs>
      {tab !== "api" && outcome && <ImportOutcome outcome={outcome} />}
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
  return (
    <div className={styles.summary} role="status">
      <ImportSummaryView summary={outcome.summary} />
    </div>
  );
}
