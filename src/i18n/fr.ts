// User-facing French labels. Every UI string lives here.
export const fr = {
  pages: {
    games: { title: "Parties" },
    analysis: { title: "Analyse" },
    play: { title: "Jouer" },
    settings: { title: "Réglages" },
  },
  errors: {
    crossOriginIsolation:
      "Isolation cross-origin inactive : le moteur multithread ne peut pas démarrer.",
  },
} as const;

export type Labels = typeof fr;
