// Themes of the lichess puzzles (docs/PUZZLES.md decision PB7), grouped as
// in the theme picker. The French labels are in `fr.pages.puzzles.themes`.

/** Groups of the theme picker, in display order. */
export const PUZZLE_THEME_GROUPS = {
  phase: ["opening", "middlegame", "endgame"],
  goal: [
    "mate",
    "mateIn1",
    "mateIn2",
    "mateIn3",
    "mateIn4",
    "mateIn5",
    "crushing",
    "advantage",
    "equality",
  ],
  motif: [
    "advancedPawn",
    "attackingF2F7",
    "attraction",
    "capturingDefender",
    "castling",
    "clearance",
    "collinearMove",
    "defensiveMove",
    "deflection",
    "discoveredAttack",
    "discoveredCheck",
    "doubleCheck",
    "enPassant",
    "exposedKing",
    "fork",
    "hangingPiece",
    "interference",
    "intermezzo",
    "kingsideAttack",
    "pin",
    "promotion",
    "queensideAttack",
    "quietMove",
    "sacrifice",
    "skewer",
    "trappedPiece",
    "underPromotion",
    "xRayAttack",
    "zugzwang",
  ],
  namedMate: [
    "anastasiaMate",
    "arabianMate",
    "backRankMate",
    "balestraMate",
    "blindSwineMate",
    "bodenMate",
    "cornerMate",
    "doubleBishopMate",
    "dovetailMate",
    "epauletteMate",
    "hookMate",
    "killBoxMate",
    "morphysMate",
    "operaMate",
    "pillsburysMate",
    "smotheredMate",
    "swallowstailMate",
    "triangleMate",
    "vukovicMate",
  ],
  endgameType: [
    "bishopEndgame",
    "knightEndgame",
    "pawnEndgame",
    "queenEndgame",
    "queenRookEndgame",
    "rookEndgame",
  ],
  length: ["oneMove", "short", "long", "veryLong"],
  origin: ["master", "masterVsMaster", "superGM"],
} as const;

export type PuzzleThemeGroup = keyof typeof PUZZLE_THEME_GROUPS;

export type PuzzleTheme =
  (typeof PUZZLE_THEME_GROUPS)[PuzzleThemeGroup][number];

/** The 73 themes of the lichess puzzle database. */
export const PUZZLE_THEMES: readonly PuzzleTheme[] =
  Object.values(PUZZLE_THEME_GROUPS).flat();

const THEME_SET: ReadonlySet<string> = new Set(PUZZLE_THEMES);

export function isPuzzleTheme(value: string): value is PuzzleTheme {
  return THEME_SET.has(value);
}
