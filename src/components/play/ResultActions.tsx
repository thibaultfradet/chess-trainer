import { useNavigate } from "react-router";
import { fr } from "../../i18n/fr.ts";
import { playStore, usePlayStore } from "../../stores/playStore.ts";
import { Button } from "../common/Button.tsx";

const labels = fr.pages.play;

export interface ResultActionsProps {
  /** Layout of the buttons, set by the parent. */
  className?: string;
}

// Buttons of a finished game, docs/UI.md §6 and decisions J10, J11, B18:
// « Voir le rapport d'analyse » once the game is recorded (never for a game
// without any move), « Nouvelle partie » back to the setup.
export function ResultActions({ className }: ResultActionsProps) {
  const hasMoves = usePlayStore((state) => state.moves.length > 0);
  const savedGameId = usePlayStore((state) => state.savedGameId);
  const navigate = useNavigate();
  const { newGame } = playStore.getState();

  return (
    <div className={className}>
      {hasMoves && (
        <Button
          disabled={savedGameId === null}
          onClick={() => {
            if (savedGameId !== null) {
              void navigate(`/analyse/${encodeURIComponent(savedGameId)}`);
            }
          }}
        >
          {labels.viewReport}
        </Button>
      )}
      <Button variant="secondary" onClick={newGame}>
        {labels.newGame}
      </Button>
    </div>
  );
}
