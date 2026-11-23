// React wrapper of chessground, docs/UI.md §3. Legal destinations come from
// chessops; the parent owns the position and receives moves as UCI.
import { Chessground } from "@lichess-org/chessground";
import "@lichess-org/chessground/assets/chessground.base.css";
import "@lichess-org/chessground/assets/chessground.cburnett.css";
import type { Api } from "@lichess-org/chessground/api";
import type { Config } from "@lichess-org/chessground/config";
import type { Key, SquareClasses } from "@lichess-org/chessground/types";
import type { Color, Role, SquareName } from "chessops";
import { parseSquare } from "chessops";
import { chessgroundDests } from "chessops/compat";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { parsePosition, toStandardUci } from "../../domain/position.ts";
import type { Classification } from "../../domain/types.ts";
import { fr } from "../../i18n/fr.ts";
import { ClassificationIcon } from "../../icons/ClassificationIcon.tsx";
import { useReducedMotion } from "../common/useReducedMotion.ts";
import {
  arrowOutline,
  drawingOf,
  squareAt,
  svgPoints,
  toggleDrawing,
  type Drawing,
} from "./annotations.ts";
import styles from "./Board.module.css";
import "./boardTheme.css";

/** Duration of chessground animations, docs/UI.md §3. */
const ANIMATION_MS = 200;

export type BoardBrush = "best" | "hint";

export type BoardShape =
  | { kind: "arrow"; from: SquareName; to: SquareName; brush: BoardBrush }
  | { kind: "highlight"; square: SquareName; brush: "hint" };

export interface BoardBadge {
  square: SquareName;
  classification: Classification;
}

export interface BoardProps {
  fen: string;
  orientation: Color;
  lastMove?: readonly [SquareName, SquareName];
  /** True when the side to move is in check. */
  check?: boolean;
  /** Color allowed to move (legal moves only), or null for a static board. */
  movable?: Color | null;
  shapes?: readonly BoardShape[];
  badges?: readonly BoardBadge[];
  /**
   * Right-button drawings are kept for each position until the scope
   * changes: a new game starts without them.
   */
  drawingScope?: string;
  onMove?: (uci: string) => void;
}

type PromotionRole = Exclude<Role, "pawn" | "king">;

/** Promotion choices, in the order of the picker. */
const PROMOTION_ROLES: readonly PromotionRole[] = [
  "queen",
  "rook",
  "bishop",
  "knight",
];

interface PendingPromotion {
  from: SquareName;
  to: SquareName;
  color: Color;
}

/** Right-button drawings of each position (FEN), for one scope. */
interface DrawingMemory {
  scope: string | undefined;
  byPosition: ReadonlyMap<string, readonly Drawing[]>;
}

const NO_SHAPES: readonly BoardShape[] = [];
const NO_DRAWINGS: readonly Drawing[] = [];

/**
 * Classes of the highlighted squares (boardTheme.css): the hint square,
 * then the squares colored with the right button.
 */
function squareClasses(
  shapes: readonly BoardShape[],
  drawings: readonly Drawing[],
): SquareClasses {
  const classes: SquareClasses = new Map();
  const add = (square: SquareName, name: string) => {
    const previous = classes.get(square);
    classes.set(square, previous ? `${previous} ${name}` : name);
  };
  for (const shape of shapes) {
    if (shape.kind === "highlight") {
      add(shape.square, shape.brush);
    }
  }
  for (const drawing of drawings) {
    if (drawing.kind === "square") {
      add(drawing.square, `drawn-${drawing.color}`);
    }
  }
  return classes;
}

/** Board coordinates (0 = left or top) of a square, for overlays. */
function squareOffset(square: SquareName, orientation: Color) {
  const file = square.charCodeAt(0) - "a".charCodeAt(0);
  const rank = Number(square[1]) - 1;
  return orientation === "white"
    ? { col: file, row: 7 - rank }
    : { col: 7 - file, row: rank };
}

/** Highlights are set apart, with the drawings of the position. */
function boardConfig(props: BoardProps): Config {
  const pos = parsePosition(props.fen);
  const movable = props.movable ?? null;
  return {
    fen: props.fen,
    orientation: props.orientation,
    turnColor: pos.turn,
    lastMove: props.lastMove ? [...props.lastMove] : undefined,
    check: props.check ?? false,
    movable: {
      color: movable ?? undefined,
      dests:
        movable === pos.turn
          ? (chessgroundDests(pos) as Map<Key, Key[]>)
          : new Map(),
    },
  };
}

export function Board(props: BoardProps) {
  const { orientation, badges, shapes = NO_SHAPES } = props;
  const boardRef = useRef<HTMLDivElement>(null);
  const elementRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<Api | null>(null);
  const propsRef = useRef(props);
  const [promotion, setPromotion] = useState<PendingPromotion | null>(null);
  const [memory, setMemory] = useState<DrawingMemory>(() => ({
    scope: props.drawingScope,
    byPosition: new Map(),
  }));
  // Drawings of another scope are dropped at the next change.
  const drawings =
    memory.scope === props.drawingScope
      ? (memory.byPosition.get(props.fen) ?? NO_DRAWINGS)
      : NO_DRAWINGS;

  useEffect(() => {
    propsRef.current = props;
  });

  const changeDrawings = useCallback(
    (
      scope: string | undefined,
      fen: string,
      change: (drawings: readonly Drawing[]) => readonly Drawing[],
    ) => {
      setMemory((previous) => {
        const byPosition =
          previous.scope === scope ? previous.byPosition : new Map();
        const current = byPosition.get(fen) ?? NO_DRAWINGS;
        const next = change(current);
        if (next === current && byPosition === previous.byPosition) {
          return previous;
        }
        const updated = new Map(byPosition);
        if (next.length > 0) {
          updated.set(fen, next);
        } else {
          updated.delete(fen);
        }
        return { scope, byPosition: updated };
      });
    },
    [],
  );

  const emitMove = useCallback(
    (from: SquareName, to: SquareName, role?: PromotionRole) => {
      const current = propsRef.current;
      const pos = parsePosition(current.fen);
      const uci = toStandardUci(pos, {
        from: parseSquare(from),
        to: parseSquare(to),
        promotion: role,
      });
      current.onMove?.(uci);
    },
    [],
  );

  // Created once; later prop changes go through `api.set`.
  useEffect(() => {
    const element = elementRef.current;
    if (!element) {
      return;
    }
    const initial = boardConfig(propsRef.current);
    const api = Chessground(element, {
      ...initial,
      // No drawing yet: the board is new.
      highlight: {
        custom: squareClasses(propsRef.current.shapes ?? NO_SHAPES, []),
      },
      coordinates: true,
      animation: { enabled: true, duration: ANIMATION_MS },
      movable: {
        ...initial.movable,
        free: false,
        showDests: true,
        events: {
          after: (orig, dest) => {
            const from = orig as SquareName;
            const to = dest as SquareName;
            const piece = api.state.pieces.get(dest);
            if (piece?.role === "pawn" && (to[1] === "1" || to[1] === "8")) {
              setPromotion({ from, to, color: piece.color });
            } else {
              emitMove(from, to);
            }
          },
        },
      },
      // The right button is ours: drawings like chess.com (annotations.ts).
      drawable: { enabled: false, visible: false },
      disableContextMenu: true,
      addDimensionsCssVarsTo: boardRef.current ?? undefined,
    });
    apiRef.current = api;
    return () => {
      api.destroy();
      apiRef.current = null;
    };
  }, [emitMove]);

  // Right button: a stroke colors a square or draws an arrow, on release.
  // Left button: cancels the stroke, or erases the drawings of the position.
  useEffect(() => {
    const board = boardRef.current;
    if (!board) {
      return;
    }
    let stroke: { from: SquareName; fen: string } | null = null;
    const squareOf = (event: MouseEvent) => {
      const api = apiRef.current;
      if (!api) {
        return null;
      }
      const bounds = api.state.dom.bounds();
      return squareAt(
        (event.clientX - bounds.left) / bounds.width,
        (event.clientY - bounds.top) / bounds.height,
        propsRef.current.orientation,
      );
    };
    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 0) {
        if (stroke) {
          stroke = null;
        } else if (squareOf(event)) {
          const { drawingScope, fen } = propsRef.current;
          changeDrawings(drawingScope, fen, () => NO_DRAWINGS);
        }
        return;
      }
      // During a drag, chessground puts the piece back instead.
      if (event.button !== 2 || apiRef.current?.state.draggable.current) {
        return;
      }
      const from = squareOf(event);
      stroke = from && { from, fen: propsRef.current.fen };
    };
    const onMouseUp = (event: MouseEvent) => {
      if (event.button !== 2 || !stroke) {
        return;
      }
      const { from, fen } = stroke;
      stroke = null;
      const to = squareOf(event);
      const { drawingScope, fen: shown } = propsRef.current;
      // Released off the board, or the position changed meanwhile.
      if (!to || fen !== shown) {
        return;
      }
      changeDrawings(drawingScope, fen, (current) =>
        toggleDrawing(current, drawingOf(from, to, event)),
      );
    };
    const onContextMenu = (event: MouseEvent) => event.preventDefault();
    board.addEventListener("mousedown", onMouseDown, { capture: true });
    board.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      board.removeEventListener("mousedown", onMouseDown, { capture: true });
      board.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, [changeDrawings]);

  // No piece animation under reduced motion (docs/UI.md decision F5).
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    apiRef.current?.set({ animation: { enabled: !reducedMotion } });
  }, [reducedMotion]);

  useEffect(() => {
    apiRef.current?.set(boardConfig(props));
    // Every prop that reaches chessground is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    props.fen,
    props.orientation,
    props.lastMove,
    props.check,
    props.movable,
  ]);

  // Before the paint, so that colored squares show up with the arrows.
  useLayoutEffect(() => {
    apiRef.current?.set({
      highlight: { custom: squareClasses(shapes, drawings) },
    });
  }, [shapes, drawings]);

  const choosePromotion = (role: PromotionRole) => {
    if (!promotion) {
      return;
    }
    setPromotion(null);
    emitMove(promotion.from, promotion.to, role);
  };

  const cancelPromotion = () => {
    setPromotion(null);
    // Puts the pawn back.
    apiRef.current?.set(boardConfig(propsRef.current));
  };

  const autoArrows = shapes.flatMap((shape) =>
    shape.kind === "arrow" ? [shape] : [],
  );
  const drawnArrows = drawings.flatMap((drawing) =>
    drawing.kind === "arrow" ? [drawing] : [],
  );

  return (
    <div ref={boardRef} className={styles.board}>
      <div ref={elementRef} className={styles.ground} />
      <svg className={styles.arrows} viewBox="0 0 100 100" aria-hidden="true">
        {autoArrows.map(({ from, to, brush }) => (
          <polygon
            key={`${brush}-${from}${to}`}
            className={styles[brush]}
            points={svgPoints(arrowOutline(from, to, orientation))}
          />
        ))}
        {drawnArrows.map(({ from, to, color }) => (
          <polygon
            key={`${from}${to}`}
            className={`${styles.drawn} ${styles[color]}`}
            points={svgPoints(arrowOutline(from, to, orientation))}
          />
        ))}
      </svg>
      {badges?.map(({ square, classification }) => {
        const { col, row } = squareOffset(square, orientation);
        return (
          <div
            key={`${square}-${classification}`}
            className={styles.badgeSquare}
            style={{ left: `${col * 12.5}%`, top: `${row * 12.5}%` }}
          >
            <ClassificationIcon
              classification={classification}
              className={styles.badge}
            />
          </div>
        );
      })}
      {promotion && (
        <PromotionPicker
          promotion={promotion}
          orientation={orientation}
          onChoose={choosePromotion}
          onCancel={cancelPromotion}
        />
      )}
    </div>
  );
}

interface PromotionPickerProps {
  promotion: PendingPromotion;
  orientation: Color;
  onChoose: (role: PromotionRole) => void;
  onCancel: () => void;
}

/** Column of choices laid over the promotion square, toward the center. */
function PromotionPicker({
  promotion,
  orientation,
  onChoose,
  onCancel,
}: PromotionPickerProps) {
  const { col, row } = squareOffset(promotion.to, orientation);
  const fromTop = row === 0;
  const labels = fr.board.promotionPieces;
  return (
    <div className={styles.promotionLayer}>
      <button
        type="button"
        className={styles.promotionBackdrop}
        aria-label={fr.board.cancelPromotion}
        onClick={onCancel}
      />
      <div
        role="group"
        aria-label={fr.board.promotion}
        className={styles.promotionPicker}
        style={{
          left: `${col * 12.5}%`,
          ...(fromTop ? { top: 0 } : { bottom: 0 }),
          flexDirection: fromTop ? "column" : "column-reverse",
        }}
      >
        {PROMOTION_ROLES.map((role) => (
          <button
            key={role}
            type="button"
            className={styles.promotionChoice}
            title={labels[role].name}
            aria-label={labels[role].name}
            onClick={() => onChoose(role)}
          >
            {labels[role].short}
          </button>
        ))}
      </div>
    </div>
  );
}
