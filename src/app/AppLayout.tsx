import { Outlet } from "react-router";
import { IsolationBanner } from "../components/common/IsolationBanner.tsx";
import styles from "./AppLayout.module.css";
import { Sidebar } from "./Sidebar.tsx";

// Global shell, docs/UI.md §3: 180 px sidebar and the page on the right.
export function AppLayout() {
  return (
    <div className={styles.app}>
      <Sidebar />
      <main className={styles.main}>
        <IsolationBanner />
        <div className={styles.content}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
