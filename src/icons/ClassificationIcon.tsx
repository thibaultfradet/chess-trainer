// Classification icons drawn by us, docs/UI.md §2: a colored disc with a
// white glyph. All glyphs are drawn in a 100 x 100 view box.
import type { ReactNode } from "react";
import type { Classification } from "../domain/types.ts";
import { fr } from "../i18n/fr.ts";
import { CLASSIFICATION_COLORS } from "./classificationColors.ts";

const GLYPH_COLOR = "#ffffff";

function textGlyph(text: string, fontSize: number): ReactNode {
  return (
    <text
      x={50}
      y={50}
      dy="0.36em"
      textAnchor="middle"
      fontSize={fontSize}
      fontWeight={800}
      letterSpacing={text.length > 1 ? -3 : 0}
      fill={GLYPH_COLOR}
    >
      {text}
    </text>
  );
}

const strokeProps = {
  fill: "none",
  stroke: GLYPH_COLOR,
  strokeWidth: 10,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function glyph(classification: Classification, color: string): ReactNode {
  switch (classification) {
    case "brilliant":
      return textGlyph("!!", 56);
    case "excellent":
      return textGlyph("!", 64);
    case "best":
      return (
        <polygon
          points="50,22 57.35,41.89 78.53,42.73 61.89,55.86 67.63,76.27 50,64.5 32.37,76.27 38.11,55.86 21.47,42.73 42.65,41.89"
          fill={GLYPH_COLOR}
          stroke={GLYPH_COLOR}
          strokeWidth={3}
          strokeLinejoin="round"
        />
      );
    case "veryGood":
      return (
        <g fill={GLYPH_COLOR}>
          <rect x={23} y={46} width={12} height={29} rx={2} />
          <path d="M39 46 L49 27 Q53 21 57 24 Q61 28 59 36 L57 44 L71 44 Q78 44 77 51 L73 70 Q72 75 66 75 L39 75 Z" />
        </g>
      );
    case "good":
      return <path d="M28 52 L43 66 L72 35" {...strokeProps} />;
    case "book":
      return (
        <g>
          <path
            d="M50 34 Q39 26 23 29 L23 71 Q39 68 50 75 Q61 68 77 71 L77 29 Q61 26 50 34 Z"
            fill={GLYPH_COLOR}
          />
          <path d="M50 36 L50 72" stroke={color} strokeWidth={3} />
        </g>
      );
    case "forced":
      return <path d="M26 50 L72 50 M55 33 L72 50 L55 67" {...strokeProps} />;
    case "inaccuracy":
      return textGlyph("?!", 52);
    case "mistake":
      return textGlyph("?", 64);
    case "blunder":
      return textGlyph("??", 52);
    case "miss":
      return <path d="M34 34 L66 66 M66 34 L34 66" {...strokeProps} />;
  }
}

export interface ClassificationIconProps {
  classification: Classification;
  /** Diameter in pixels. */
  size?: number;
  className?: string;
}

export function ClassificationIcon({
  classification,
  size = 18,
  className,
}: ClassificationIconProps) {
  const color = CLASSIFICATION_COLORS[classification];
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={fr.classifications[classification]}
      data-classification={classification}
    >
      <circle cx={50} cy={50} r={50} fill={color} />
      {glyph(classification, color)}
    </svg>
  );
}
