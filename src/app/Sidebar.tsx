import { useLiveQuery } from "dexie-react-hooks";
import { NavLink, useMatch } from "react-router";
import { NavIcon, type NavIconName } from "../components/common/NavIcon.tsx";
import { fr } from "../i18n/fr.ts";
import { settingsRepo } from "../services/db/settingsRepo.ts";
import styles from "./Sidebar.module.css";
import { useOllamaStatus } from "./useOllamaStatus.ts";

interface NavItem {
  to: string;
  /** Route pattern that marks the link as active. */
  match: string;
  icon: NavIconName;
  label: string;
}

/**
 * Navigation links. "Analyse" opens the last game opened on the analysis
 * page, or the games list before any (docs/UI.md decision R1).
 */
function navItems(lastGameId: string | undefined): NavItem[] {
  return [
    {
      to: "/parties",
      match: "/parties",
      icon: "games",
      label: fr.pages.games.title,
    },
    {
      to:
        lastGameId === undefined
          ? "/parties"
          : `/analyse/${encodeURIComponent(lastGameId)}`,
      match: "/analyse/*",
      icon: "analysis",
      label: fr.pages.analysis.title,
    },
    { to: "/jouer", match: "/jouer", icon: "play", label: fr.pages.play.title },
    {
      to: "/problemes",
      match: "/problemes",
      icon: "puzzles",
      label: fr.pages.puzzles.title,
    },
    {
      to: "/reglages",
      match: "/reglages",
      icon: "settings",
      label: fr.pages.settings.title,
    },
  ];
}

function SidebarLink({ item }: { item: NavItem }) {
  const active = useMatch(item.match) !== null;
  return (
    <NavLink
      to={item.to}
      className={active ? `${styles.link} ${styles.active}` : styles.link}
      aria-current={active ? "page" : undefined}
    >
      <NavIcon name={item.icon} />
      <span>{item.label}</span>
    </NavLink>
  );
}

export function Sidebar() {
  const ollamaAvailable = useOllamaStatus();
  const lastGameId = useLiveQuery(() => settingsRepo.get("lastOpenedGameId"));
  return (
    <aside className={styles.sidebar}>
      <div className={styles.name}>{fr.app.name}</div>
      <nav className={styles.nav} aria-label={fr.app.navigation}>
        {navItems(lastGameId).map((item) => (
          <SidebarLink key={item.match} item={item} />
        ))}
      </nav>
      <div className={styles.status} role="status">
        <span
          className={
            ollamaAvailable ? `${styles.dot} ${styles.online}` : styles.dot
          }
          aria-hidden="true"
        />
        {ollamaAvailable ? fr.coachStatus.online : fr.coachStatus.offline}
      </div>
    </aside>
  );
}
