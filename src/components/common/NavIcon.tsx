// Navigation icons drawn by us (24 x 24, stroked with the current color).
export type NavIconName =
  "games" | "analysis" | "play" | "puzzles" | "settings";

const PATHS: Record<NavIconName, string> = {
  // Stacked list.
  games: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  // Rising chart line.
  analysis: "M3 3v18h18M7 15l4-4 3 3 6-6",
  // Pawn.
  play: "M12 4a3 3 0 0 1 2 5.2c1.4.9 2 2.3 2 3.8h-2l1 4H9l1-4H8c0-1.5.6-2.9 2-3.8A3 3 0 0 1 12 4zM6 20h12",
  // Target: the move to find.
  puzzles:
    "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 12h.01",
  // Sliders.
  settings:
    "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4",
};

export function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
