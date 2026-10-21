import { fr } from "../../i18n/fr.ts";
import styles from "./IsolationBanner.module.css";

// The multithreaded engine needs SharedArrayBuffer, which is only available
// when the page is cross-origin isolated (COOP/COEP headers).
export function IsolationBanner() {
  if (globalThis.crossOriginIsolated) {
    return null;
  }
  return (
    <div className={styles.banner} role="alert">
      {fr.errors.crossOriginIsolation}
    </div>
  );
}
