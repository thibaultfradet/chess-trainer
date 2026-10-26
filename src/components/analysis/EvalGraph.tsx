import { useMemo, useRef, useState, type PointerEvent } from "react";
import type { ClassifiedMove } from "../../domain/classify.ts";
import { fr } from "../../i18n/fr.ts";
import { CLASSIFICATION_COLORS } from "../../icons/classificationColors.ts";
import { useElementSize } from "../common/useElementSize.ts";
import styles from "./EvalGraph.module.css";
import {
  areaPath,
  GRAPH_DOT_RADIUS,
  GRAPH_HEIGHT,
  graphDots,
  graphPoints,
  plyAtX,
  plyX,
  whiteWinPercents,
} from "./evalGraph.ts";

/** Width of the current move line (px). */
const CURRENT_LINE_WIDTH = 2;

/** Gap between the hovered position and its tooltip (px). */
const TOOLTIP_GAP = 6;

export interface EvalGraphProps {
  moves: readonly ClassifiedMove[];
  /** Current position. */
  ply: number;
  /** Tooltip of a position: `12. Cf3`. */
  labelOf(ply: number): string;
  onSelect(ply: number): void;
}

// Evaluation graph of the report, docs/UI.md §4 and decision R8: White's
// win% as a white area rising from the bottom, dots on the notable moves,
// a line on the current move. A click goes to the nearest position.
export function EvalGraph({ moves, ply, labelOf, onSelect }: EvalGraphProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(ref);
  const [hovered, setHovered] = useState<number | null>(null);
  const height = GRAPH_HEIGHT;
  const wins = useMemo(() => whiteWinPercents(moves), [moves]);
  const lastPly = Math.max(0, wins.length - 1);
  const points = graphPoints(wins, width, height);
  const dots = graphDots(moves, width, height);
  const half = CURRENT_LINE_WIDTH / 2;
  const currentX = Math.min(
    Math.max(plyX(ply, lastPly, width), half),
    width - half,
  );

  const plyAt = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return plyAtX(event.clientX - rect.left, lastPly, rect.width);
  };

  const hoveredX = hovered === null ? 0 : plyX(hovered, lastPly, width);
  // The tooltip opens toward the middle, so it never leaves the graph.
  const tooltipStyle =
    hoveredX < width / 2
      ? { left: hoveredX + TOOLTIP_GAP }
      : { right: width - hoveredX + TOOLTIP_GAP };

  return (
    <div ref={ref} className={styles.graph} style={{ height }}>
      {width > 0 && (
        <svg
          className={styles.svg}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={fr.pages.analysis.report.graph}
          onClick={(event) => onSelect(plyAt(event))}
          onPointerMove={(event) => setHovered(plyAt(event))}
          onPointerLeave={() => setHovered(null)}
        >
          <rect className={styles.background} width={width} height={height} />
          <path className={styles.area} d={areaPath(points, height)} />
          <line
            className={styles.midline}
            x1={0}
            x2={width}
            y1={height / 2}
            y2={height / 2}
          />
          <line
            className={styles.current}
            x1={currentX}
            x2={currentX}
            y1={0}
            y2={height}
            strokeWidth={CURRENT_LINE_WIDTH}
          />
          {dots.map((dot) => (
            <circle
              key={dot.ply}
              cx={dot.x}
              cy={dot.y}
              r={GRAPH_DOT_RADIUS}
              fill={CLASSIFICATION_COLORS[dot.classification]}
            />
          ))}
        </svg>
      )}
      {hovered !== null && (
        <div className={styles.tooltip} style={tooltipStyle}>
          {labelOf(hovered)}
        </div>
      )}
    </div>
  );
}
