import { useEffect } from "react";
import { fr } from "../../i18n/fr.ts";
import { analysisStore, useAnalysisStore } from "../../stores/analysisStore.ts";
import styles from "./CoachText.module.css";

const labels = fr.coach;

export interface CoachTextProps {
  /** Position after the explained move, the current one. */
  ply: number;
}

// Coach block of the move card, docs/UI.md decisions K1 to K4: the current
// move is explained while the card is shown, the text streams in, and a
// fallback text is followed by its mention.
export function CoachText({ ply }: CoachTextProps) {
  const coach = useAnalysisStore((state) => state.coach);

  useEffect(() => {
    const { explain, stopExplaining } = analysisStore.getState();
    explain();
    return () => stopExplaining();
  }, [ply]);

  if (coach?.ply !== ply || coach.status === "thinking") {
    return <p className={styles.muted}>{labels.thinking}</p>;
  }
  if (coach.status === "failed") {
    return null;
  }
  return (
    <div className={styles.coach}>
      <p className={styles.text}>{coach.text}</p>
      {coach.notice !== null && (
        <p className={styles.muted}>
          {coach.notice === "offline"
            ? labels.simplifiedOffline
            : labels.simplified}
        </p>
      )}
    </div>
  );
}
