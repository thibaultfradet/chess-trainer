import { NavLink, useMatch } from "react-router";
import { NavIcon, type NavIconName } from "../components/common/NavIcon.tsx";
import { fr } from "../i18n/fr.ts";
import styles from "./Sidebar.module.css";
import { useOllamaStatus } from "./useOllamaStatus.ts";

interface NavItem {
  to: string;
  /** Route pattern that marks the link as active. */
  match: string;
  icon: NavIconName;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    to: "/parties",
    match: "/parties",
    icon: "games",
    label: fr.pages.games.title,
  },
  // Temporary target until games can be opened from the games list.
  {
    to: "/analyse/demo",
    match: "/analyse/*",
    icon: "analysis",
    label: fr.pages.analysis.title,
  },
  { to: "/jouer", match: "/jouer", icon: "play", label: fr.pages.play.title },
  {
    to: "/reglages",
    match: "/reglages",
    icon: "settings",
    label: fr.pages.settings.title,
  },
];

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
  return (
    <aside className={styles.sidebar}>
      <div className={styles.name}>{fr.app.name}</div>
      <nav className={styles.nav} aria-label={fr.app.navigation}>
        {NAV_ITEMS.map((item) => (
          <SidebarLink key={item.to} item={item} />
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
