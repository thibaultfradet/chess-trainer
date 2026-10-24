// User-facing French labels. Every UI string lives here.
export const fr = {
  app: {
    name: "Chess Trainer",
    navigation: "Navigation principale",
  },
  board: {
    promotion: "Promotion",
    promotionPieces: {
      queen: { short: "D", name: "Dame" },
      rook: { short: "T", name: "Tour" },
      bishop: { short: "F", name: "Fou" },
      knight: { short: "C", name: "Cavalier" },
    },
    cancelPromotion: "Annuler la promotion",
    evaluation: "Évaluation",
  },
  coachStatus: {
    online: "Coach disponible",
    offline: "Coach hors ligne",
  },
  classifications: {
    brilliant: "Brillant",
    excellent: "Excellent",
    best: "Meilleur coup",
    veryGood: "Très bon",
    good: "Bon",
    book: "Théorie",
    forced: "Forcé",
    inaccuracy: "Imprécision",
    mistake: "Erreur",
    blunder: "Gaffe",
    miss: "Occasion manquée",
  },
  pages: {
    games: { title: "Parties" },
    analysis: { title: "Analyse" },
    play: { title: "Jouer" },
    settings: { title: "Réglages" },
    debugEngine: {
      title: "Débogage du moteur",
      fen: "FEN",
      depth: "Profondeur",
      multiPv: "MultiPV",
      analyse: "Analyser",
      invalidFen: "FEN invalide",
      engine: "Moteur",
      isolation: "Isolation cross-origin",
      yes: "oui",
      no: "non",
      cores: "Cœurs logiques",
      threads: "Threads utilisés",
      hash: "Hash (Mo)",
      nps: "Nœuds/s",
      nodes: "Nœuds",
      time: "Temps (ms)",
      seldepth: "Profondeur sélective",
      status: {
        loading: "Chargement du moteur…",
        ready: "Prêt",
        analysing: "Analyse en cours…",
        done: "Analyse terminée",
        error: "Erreur du moteur",
      },
      columns: {
        rank: "#",
        score: "Éval.",
        depth: "Prof.",
        pv: "Variante",
      },
    },
  },
  errors: {
    crossOriginIsolation:
      "Isolation cross-origin inactive : le moteur multithread ne peut pas démarrer.",
  },
} as const;

export type Labels = typeof fr;
