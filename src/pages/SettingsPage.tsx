import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "../components/common/Button.tsx";
import { fr } from "../i18n/fr.ts";
import type { Usernames } from "../services/db/schema.ts";
import { loadUsernames, saveUsernames } from "../services/import/usernames.ts";
import styles from "./SettingsPage.module.css";

const labels = fr.pages.settings;

/** Time the « Pseudos enregistrés » confirmation stays visible, in ms. */
const SAVED_NOTICE_MS = 3000;

// Settings page, docs/UI.md §7. Only the usernames for now.
export function SettingsPage() {
  const usernames = useLiveQuery(() => loadUsernames(), []);

  return (
    <div className={styles.page}>
      <h1>{labels.title}</h1>
      {usernames !== undefined && <UsernamesForm initial={usernames} />}
    </div>
  );
}

function UsernamesForm({ initial }: { initial: Usernames }) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const chesscomId = useId();
  const lichessId = useId();

  useEffect(() => {
    if (!saved) {
      return;
    }
    const timer = window.setTimeout(() => setSaved(false), SAVED_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [saved]);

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
