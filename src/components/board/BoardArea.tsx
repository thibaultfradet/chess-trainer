import { useRef, type ReactNode } from "react";
import { useElementSize } from "../common/useElementSize.ts";
import styles from "./BoardArea.module.css";

/** Heights and widths mirrored in BoardArea.module.css. */
const STRIP_HEIGHT = 40;
const GAP = 8;
const EVAL_BAR_WIDTH = 24;

export interface BoardAreaProps {
  top: ReactNode;
  bottom: ReactNode;
  evalBar?: ReactNode;
  /** The board, sized by the area. */
  children: ReactNode;
}

/**
 * Board column of docs/UI.md §3: player strips above and below, evaluation
 * bar on the left. The board is the largest square that fits the available
 * room, rounded down to a multiple of 8 px for crisp squares.
 */
export function BoardArea({ top, bottom, evalBar, children }: BoardAreaProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(ref);
  const evalRoom = evalBar === undefined ? 0 : EVAL_BAR_WIDTH + GAP;
  const fit = Math.min(height - 2 * (STRIP_HEIGHT + GAP), width - evalRoom);
  const boardSize = Math.max(0, Math.floor(fit / 8) * 8);

  return (
    <div ref={ref} className={styles.area}>
      {boardSize > 0 && (
        <div className={styles.column} style={{ width: boardSize + evalRoom }}>
          <div className={styles.strip} style={{ paddingLeft: evalRoom }}>
            {top}
          </div>
          <div className={styles.row} style={{ height: boardSize }}>
            {evalBar !== undefined && (
              <div className={styles.evalBar}>{evalBar}</div>
            )}
            <div style={{ width: boardSize, height: boardSize }}>
              {children}
            </div>
          </div>
          <div className={styles.strip} style={{ paddingLeft: evalRoom }}>
            {bottom}
          </div>
        </div>
      )}
    </div>
  );
}
