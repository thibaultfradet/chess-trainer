import { useRef } from "react";
import { fr } from "../../i18n/fr.ts";
import { useElementSize } from "../common/useElementSize.ts";
import styles from "./RatingGraph.module.css";
import { linePath, RATING_GRAPH_HEIGHT, ratingPoints } from "./ratingGraph.ts";

export interface RatingGraphProps {
  /** Ratings, oldest first. */
  series: readonly number[];
}

// Rating curve of the history tab (docs/PUZZLES.md §4), in-house SVG.
export function RatingGraph({ series }: RatingGraphProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(ref);
  const height = RATING_GRAPH_HEIGHT;
  const points = ratingPoints(series, width, height);
  return (
    <div ref={ref} className={styles.graph} style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={fr.pages.puzzles.history.graph}
        >
          <path className={styles.line} d={linePath(points)} />
        </svg>
      )}
    </div>
  );
}
