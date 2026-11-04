// Icons of the play page drawn by us (24 x 24, stroked with the current
// color), decisions J4 and J7.
export type PlayIconName = "eye" | "eyeOff" | "flip";

const EYE =
  "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z";

const PATHS: Record<PlayIconName, string> = {
  eye: EYE,
  // The same eye, struck through.
  eyeOff: `${EYE} M4 4l16 16`,
  // Anticlockwise open circle arrow (⟲), as on the analysis page.
  flip: "M4.5 12a7.5 7.5 0 1 0 2.2-5.3 M4.5 4v4.5H9",
};

export function PlayIcon({ name }: { name: PlayIconName }) {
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
