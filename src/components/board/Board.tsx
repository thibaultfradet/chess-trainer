// React wrapper of chessground, docs/UI.md §3. Legal destinations come from
// chessops; the parent owns the position and receives moves as UCI.
import { Chessground } from "@lichess-org/chessground";
import "@lichess-org/chessground/assets/chessground.base.css";
import "@lichess-org/chessground/assets/chessground.cburnett.css";
import type { Api } from "@lichess-org/chessground/api";
import type { Config } from "@lichess-org/chessground/config";
import type { DrawBrushes, DrawShape } from "@lichess-org/chessground/draw";
import type { Key, SquareClasses } from "@lichess-org/chessground/types";
import type { Color, Role, SquareName } from "chessops";
import { parseSquare } from "chessops";
import { chessgroundDests } from "chessops/compat";
import { useCallback, useEffect, useRef, useState } from "react";
import { parsePosition, toStandardUci } from "../../domain/position.ts";
import type { Classification } from "../../domain/types.ts";
import { fr } from "../../i18n/fr.ts";
import { ClassificationIcon } from "../../icons/ClassificationIcon.tsx";
import { useReducedMotion } from "../common/useReducedMotion.ts";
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

/**
 * Brushes read from the theme tokens (SVG attributes cannot use var()).
 * chessground merges them into its default brushes.
 */
function themeBrushes(): DrawBrushes {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(name).trim();
  const opacity = Number(token("--arrow-opacity")) || 1;
  const brushes: Partial<DrawBrushes> = {
    best: { key: "best", color: token("--arrow-best"), opacity, lineWidth: 12 },
    hint: { key: "hint", color: token("--arrow-hint"), opacity, lineWidth: 12 },
  };
  return brushes as DrawBrushes;
}

/** Board coordinates (0 = left or top) of a square, for overlays. */
function squareOffset(square: SquareName, orientation: Color) {
  const file = square.charCodeAt(0) - "a".charCodeAt(0);
  const rank = Number(square[1]) - 1;
  return orientation === "white"
    ? { col: file, row: 7 - rank }
    : { col: 7 - file, row: rank };
}

function boardConfig(props: BoardProps): Config {
  const pos = parsePosition(props.fen);
  const movable = props.movable ?? null;
  const autoShapes: DrawShape[] = [];
  const highlights: SquareClasses = new Map();
  for (const shape of props.shapes ?? []) {
    if (shape.kind === "arrow") {
      autoShapes.push({ orig: shape.from, dest: shape.to, brush: shape.brush });
    } else {
      highlights.set(shape.square, shape.brush);
    }
  }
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
    highlight: { custom: highlights },
    drawable: { autoShapes },
  };
}

export function Board(props: BoardProps) {
  const { orientation, badges } = props;
  const elementRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<Api | null>(null);
  const propsRef = useRef(props);
  const [promotion, setPromotion] = useState<PendingPromotion | null>(null);

  useEffect(() => {
    propsRef.current = props;
  });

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
      drawable: { ...initial.drawable, brushes: themeBrushes() },
    });
    apiRef.current = api;
    return () => {
      api.destroy();
      apiRef.current = null;
    };
  }, [emitMove]);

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
    props.shapes,
  ]);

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

  return (
    <div className={styles.board}>
      <div ref={elementRef} className={styles.ground} />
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
