import { useEffect, useId, useRef, type ReactNode } from "react";
import { fr } from "../../i18n/fr.ts";
import { Button } from "./Button.tsx";
import styles from "./Modal.module.css";

interface ModalProps {
  open: boolean;
  title: string;
  /** Called on « Fermer » and on Escape. */
  onClose: () => void;
  children: ReactNode;
}

/** Modal dialog built on the native `<dialog>` element. */
export function Modal({ open, title, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <header className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <Button variant="secondary" onClick={onClose}>
          {fr.common.close}
        </Button>
      </header>
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}
