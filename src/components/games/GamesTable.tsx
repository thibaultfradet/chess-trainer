import { fr } from "../../i18n/fr.ts";
import type { GameRecord } from "../../services/db/schema.ts";
import { ButtonLink } from "../common/Button.tsx";
import {
  formatDate,
  formatTimeClass,
  opponentLabel,
  resultBadge,
} from "./gameFormat.ts";
import styles from "./GamesTable.module.css";

const labels = fr.pages.games;

interface GamesTableProps {
  games: readonly GameRecord[];
}

export function GamesTable({ games }: GamesTableProps) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th>{labels.columns.date}</th>
          <th>{labels.columns.platform}</th>
          <th>{labels.columns.timeClass}</th>
          <th>{labels.columns.opponent}</th>
          <th>{labels.columns.result}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {games.map((game) => (
          <tr key={game.id}>
            <td>{formatDate(game.playedAt)}</td>
            <td>{labels.platforms[game.platform]}</td>
            <td>{formatTimeClass(game)}</td>
            <td>{opponentLabel(game)}</td>
            <td>
              <ResultBadge game={game} />
            </td>
            <td className={styles.action}>
              <ButtonLink
                variant="secondary"
                to={`/analyse/${encodeURIComponent(game.id)}`}
              >
                {labels.analyse}
              </ButtonLink>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ResultBadge({ game }: { game: GameRecord }) {
  const badge = resultBadge(game);
  if (badge === null) {
    return null;
  }
  if (badge.kind === "score") {
    return <span className={styles.score}>{badge.score}</span>;
  }
  const label = labels.outcomes[badge.outcome];
  return (
    <span
      className={`${styles.dot} ${styles[badge.outcome]}`}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}
