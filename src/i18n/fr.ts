// User-facing French labels. Every UI string lives here.

/** Singular for 0 and 1, plural above, as in French. */
function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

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
    /** Label of the evaluation bar on a finished game. */
    outcomes: {
      white: "1-0",
      black: "0-1",
      draw: "½-½",
    },
  },
  /** French algebraic notation: piece letter by English SAN letter. */
  notation: {
    K: "R",
    Q: "D",
    R: "T",
    B: "F",
    N: "C",
  },
  coachStatus: {
    online: "Coach disponible",
    offline: "Coach hors ligne",
  },
  /** Coach of the move card, docs/COACH.md and docs/UI.md decisions K1 to K4. */
  coach: {
    thinking: "Le coach réfléchit…",
    simplified: "Explication simplifiée",
    simplifiedOffline: "Explication simplifiée (coach hors ligne)",
    /** Values of the facts sent to the coach (decision C15). */
    facts: {
      sides: { white: "blancs", black: "noirs" },
      pieces: {
        king: "roi",
        queen: "dame",
        rook: "tour",
        bishop: "fou",
        knight: "cavalier",
        pawn: "pion",
      },
      motifs: {
        hanging: "pièce en prise",
        undefended: "pièce non défendue",
        fork: "fourchette",
        absolutePin: "clouage absolu",
        relativePin: "clouage relatif",
        skewer: "enfilade",
        discoveredAttack: "attaque à la découverte",
        discoveredCheck: "échec à la découverte",
        doubleCheck: "échec double",
        imminentMate: "mat imminent",
        backRankMate: "mat du couloir",
        overload: "surcharge",
        promotionThreat: "menace de promotion",
      },
      /** Result of a game, in the game summary facts (decision C29). */
      results: {
        white: "victoire des blancs",
        black: "victoire des noirs",
        draw: "nulle",
      },
      /** A piece taken along a line: `fou e4 (noirs)`. */
      capture: (piece: string, square: string, side: string) =>
        `${piece} ${square} (${side})`,
    },
    /** Template text without the coach, decisions C24 and C25. */
    fallback: {
      brilliant: "Un vrai sacrifice, qui tient : bravo !",
      excellent: "C'était le seul bon coup : bien vu !",
      hanging: (pieces: string) => `Ton coup laisse ${pieces} en prise.`,
      threat: (san: string) => `Tu n'as pas paré la menace ${san}.`,
      mateAllowed: (moves: number, backRank: boolean) =>
        `Ton coup permet un mat en ${moves}${backRank ? " (mat du couloir)" : ""}.`,
      mateMissed: (moves: number, backRank: boolean) =>
        `Tu avais un mat en ${moves}${backRank ? " (mat du couloir)" : ""}.`,
      allowed: (motif: string) => `Ton coup permet à l'adversaire ${motif}.`,
      missed: (motif: string) => `Le meilleur coup créait ${motif}.`,
      /** Last separator of a list: `le roi et la tour a8`. */
      and: " et ",
      /** A piece as a subject or an object: `le fou`, `la tour`. */
      the: {
        king: "le roi",
        queen: "la dame",
        rook: "la tour",
        bishop: "le fou",
        knight: "le cavalier",
        pawn: "le pion",
      },
      /** A piece after « de »: `du fou`, `de la tour`. */
      of: {
        king: "du roi",
        queen: "de la dame",
        rook: "de la tour",
        bishop: "du fou",
        knight: "du cavalier",
        pawn: "du pion",
      },
      /** Motifs as noun phrases; pieces are already written (`du fou e4`). */
      motifs: {
        hanging: (target: string) => `une attaque sur ${target}, en prise`,
        fork: (ofAttacker: string, targets: string) =>
          `une fourchette ${ofAttacker} sur ${targets}`,
        pin: (ofPinned: string, pinner: string) =>
          `un clouage ${ofPinned} par ${pinner}`,
        skewer: (ofFront: string, ofBack: string, attacker: string) =>
          `une enfilade ${ofFront} et ${ofBack} par ${attacker}`,
        discoveredAttack: (ofAttacker: string, target: string) =>
          `une attaque à la découverte ${ofAttacker} sur ${target}`,
        discoveredCheck: (ofAttacker: string) =>
          `un échec à la découverte ${ofAttacker}`,
        doubleCheck: (ofCheckers: string) => `un échec double ${ofCheckers}`,
        overload: (ofDefender: string, ofDefended: string) =>
          `la surcharge ${ofDefender}, unique défenseur ${ofDefended}`,
        promotionThreat: (ofPawn: string) =>
          `une menace de promotion ${ofPawn}`,
      },
    },
    /** Template summary of a game without the coach, decision C32. */
    summary: {
      accuracy: (user: string, opponent: string) =>
        `Ta précision : ${user}, contre ${opponent} pour ton adversaire.`,
      userAccuracy: (user: string) => `Ta précision : ${user}.`,
      /** `Blancs 87,4, Noirs 72,1` when the user's side is unknown. */
      sidesAccuracy: (sides: string) => `Précision : ${sides}.`,
      sideAccuracy: (side: string, accuracy: string) => `${side} ${accuracy}`,
      opening: (name: string) => `Ouverture : ${name}.`,
      errors: (counts: string) => `Tu as fait ${counts}.`,
      noErrors: "Tu n'as fait aucune erreur notable : bravo !",
      sideErrors: (side: string, counts: string) =>
        `Les ${side} ont fait ${counts}.`,
      sideNoErrors: (side: string) =>
        `Les ${side} n'ont fait aucune erreur notable.`,
      sides: { white: "Blancs", black: "Noirs" },
      /** Errors in the order of the sentence: `1 gaffe`, `2 erreurs`. */
      counts: {
        blunder: (count: number) =>
          `${count} ${count > 1 ? "gaffes" : "gaffe"}`,
        mistake: (count: number) =>
          `${count} ${count > 1 ? "erreurs" : "erreur"}`,
        miss: (count: number) =>
          `${count} ${count > 1 ? "occasions manquées" : "occasion manquée"}`,
        inaccuracy: (count: number) =>
          `${count} ${count > 1 ? "imprécisions" : "imprécision"}`,
      },
      /** `23. Fxe5 (Gaffe, meilleur coup Cf3)`. */
      moment: (
        number: string,
        san: string,
        classification: string,
        best: string,
      ) => `${number} ${san} (${classification}, meilleur coup ${best})`,
      oneMoment: (moment: string) => `Le moment clé : ${moment}.`,
      moments: (moments: string) => `Les moments clés : ${moments}.`,
    },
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
  common: {
    close: "Fermer",
    none: "—",
  },
  pages: {
    games: {
      title: "Parties",
      import: "Importer",
      empty: "Aucune partie importée. Cliquez sur « Importer » pour commencer.",
      analyse: "Analyser",
      viewReport: "Voir le rapport",
      showMore: "Afficher plus",
      filters: {
        label: "Filtres",
        platform: "Plateforme",
        timeClass: "Cadence",
        result: "Résultat",
        from: "Du",
        to: "Au",
        allPlatforms: "Toutes",
        allTimeClasses: "Toutes",
        allResults: "Tous",
        outcomes: {
          win: "Victoires",
          draw: "Nulles",
          loss: "Défaites",
        },
        reset: "Réinitialiser",
        count: (count: number) => plural(count, "partie", "parties"),
        noMatch: "Aucune partie ne correspond aux filtres.",
      },
      columns: {
        date: "Date",
        platform: "Plateforme",
        timeClass: "Cadence",
        opponent: "Adversaire",
        result: "Résultat",
        accuracy: "Précision",
      },
      platforms: {
        pgn: "PGN",
        chesscom: "Chess.com",
        lichess: "Lichess",
        bot: "Bot",
      },
      timeClasses: {
        bullet: "Bullet",
        blitz: "Blitz",
        rapid: "Rapide",
        classical: "Classique",
        correspondence: "Correspondance",
      },
      outcomes: {
        win: "Victoire",
        draw: "Nulle",
        loss: "Défaite",
      },
      importModal: {
        title: "Importer des parties",
        tabs: {
          paste: "Coller un PGN",
          file: "Fichier PGN",
          api: "Chess.com / Lichess",
        },
        pastePlaceholder: "Collez ici une ou plusieurs parties au format PGN",
        submit: "Importer",
        failed: "L'import a échoué.",
        api: {
          platform: "Plateforme",
          username: "Pseudo",
          period: "Période",
          periods: {
            "1m": "1 mois",
            "3m": "3 mois",
            "12m": "12 mois",
            all: "Tout",
          },
          update: "Mettre à jour",
          lastSync: (date: string) => `Dernière synchronisation : ${date}`,
          cancel: "Annuler",
          cancelled: "Import annulé.",
          searchingArchives: "Chess.com : recherche des archives…",
          archive: (current: number, total: number) =>
            `Chess.com : archive ${current} / ${total}`,
          received: (count: number) =>
            `Lichess : ${plural(count, "partie reçue", "parties reçues")}`,
          rateLimitWait: (platform: string) =>
            `${platform} limite les requêtes : nouvel essai dans 60 s…`,
          errors: {
            userNotFound: (platform: string) =>
              `Pseudo introuvable sur ${platform}.`,
            rateLimited: (platform: string) =>
              `${platform} limite toujours les requêtes : réessaie plus tard.`,
            http: (platform: string) =>
              `${platform} ne répond pas correctement : réessaie plus tard.`,
            network: "Erreur réseau : vérifie ta connexion.",
          },
        },
      },
      summary: {
        imported: (count: number) =>
          plural(count, "partie importée", "parties importées"),
        duplicates: (count: number) =>
          plural(count, "doublon ignoré", "doublons ignorés"),
        errors: (count: number) => plural(count, "erreur", "erreurs"),
      },
      importErrors: {
        game: (index: number, fileName: string | null) =>
          fileName === null
            ? `Partie ${index}`
            : `Partie ${index} de ${fileName}`,
        syntax: "PGN illisible",
        invalidPosition: "position de départ (FEN) invalide",
        unsupportedVariant: (variant: string) =>
          `variante non prise en charge (${variant})`,
        noMoves: "aucun coup",
        illegalMove: (move: string) => `coup ${move} illégal`,
      },
    },
    analysis: {
      title: "Analyse",
      progress: (done: number, total: number) =>
        `Analyse en cours… ${done} / ${total} positions`,
      cancel: "Annuler",
      cancelled: "Analyse annulée",
      restart: "Relancer l'analyse",
      notFound: "Partie introuvable.",
      backToGames: "Retour aux parties",
      failed: "L'analyse a échoué.",
      retry: "Réessayer",
      tabs: {
        report: "Rapport",
        moves: "Coups",
      },
      report: {
        opening: "Ouverture",
        accuracy: "Précision",
        colors: {
          white: "Blancs",
          black: "Noirs",
        },
        graph: "Graphique d'évaluation",
        review: "Revoir les coups",
        /** Summary of the coach, docs/UI.md decisions K9 to K15. */
        summary: {
          title: "Résumé du coach",
          generate: "Générer le résumé",
        },
        /** Under the accuracy tiles, games against the bot only. */
        assistance: (hints: number, undos: number) =>
          `Indices : ${hints} · Annulations : ${undos}`,
      },
      card: {
        start: "Position de départ",
        phrases: {
          brilliant: (san: string) => `${san} est un coup brillant`,
          excellent: (san: string) => `${san} est excellent`,
          best: (san: string) => `${san} est le meilleur coup`,
          veryGood: (san: string) => `${san} est un très bon coup`,
          good: (san: string) => `${san} est un bon coup`,
          forced: (san: string) => `${san} est un coup forcé`,
          inaccuracy: (san: string) => `${san} est une imprécision`,
          mistake: (san: string) => `${san} est une erreur`,
          blunder: (san: string) => `${san} est une gaffe`,
          miss: (san: string) => `${san} est une occasion manquée`,
        },
        book: (san: string, opening: string | null) =>
          opening === null
            ? `${san} est un coup de théorie`
            : `${san} est un coup de théorie (${opening})`,
        bestWas: (san: string) => `Le meilleur coup était ${san}.`,
        line: "Variante :",
        showBest: "Voir le meilleur coup",
        backToGame: "Retour à la partie",
      },
      retryMode: {
        prompt: (color: "white" | "black") =>
          `Trouve un meilleur coup pour les ${color === "white" ? "Blancs" : "Noirs"}`,
        evaluating: "Évaluation du coup…",
        accepted: "Bien joué !",
        rejected: "Ce n'est pas le meilleur coup, réessaie",
        showSolution: "Voir la solution",
        quit: "Quitter",
      },
      navigation: {
        first: "Début",
        previous: "Coup précédent",
        next: "Coup suivant",
        last: "Fin",
        flip: "Retourner l'échiquier",
      },
    },
    play: {
      title: "Jouer",
      start: "Jouer",
      setup: {
        tier: "Niveau",
        color: "Couleur",
        timeControl: "Cadence",
      },
      moves: "Coups",
      tiers: {
        beginner: "Débutant",
        novice: "Novice",
        amateur: "Amateur",
        intermediate: "Intermédiaire",
        club: "Club",
        advanced: "Confirmé",
        expert: "Expert",
        master: "Maître",
        maximum: "Maximum",
      },
      /** `Club · ≈ 1600`, in the list of tiers. */
      tierOption: (tier: string, elo: number) => `${tier} · ≈ ${elo}`,
      colors: {
        white: "Blancs",
        random: "Aléatoire",
        black: "Noirs",
      },
      timeControls: {
        none: "Sans pendule",
        "3+2": "3+2",
        "5+0": "5+0",
        "10+0": "10+0",
        "15+10": "15+10",
        "30+0": "30+0",
      },
      hint: (count: number) => `Indice (${count})`,
      undo: "Annuler le coup",
      resign: "Abandonner",
      flip: "Retourner l'échiquier",
      showEval: "Afficher l'évaluation",
      hideEval: "Masquer l'évaluation",
      engineError:
        "Le moteur a rencontré une erreur. La partie est interrompue.",
      resignConfirm: {
        title: "Abandonner la partie ?",
        confirm: "Abandonner",
        cancel: "Continuer",
      },
      leaveConfirm: {
        title: "Quitter la partie en cours ?",
        text: "Elle sera perdue.",
        confirm: "Quitter",
        cancel: "Continuer",
      },
      outcomes: {
        win: "Victoire",
        loss: "Défaite",
        draw: "Nulle",
      },
      causes: {
        checkmate: "par mat",
        timeout: "au temps",
        resignation: "par abandon",
        stalemate: "par pat",
        repetition: "par répétition",
        fiftyMoves: "règle des 50 coups",
        insufficientMaterial: "matériel insuffisant",
      },
      viewReport: "Voir le rapport d'analyse",
      newGame: "Nouvelle partie",
      /** Stored game against the bot (PGN headers). */
      record: {
        event: "Partie contre le bot",
        me: "Moi",
        bot: (tier: string, elo: number) => `Stockfish (${tier} ≈ ${elo})`,
      },
    },
    settings: {
      title: "Réglages",
      usernames: {
        title: "Mes pseudos",
        chesscom: "Pseudo Chess.com",
        lichess: "Pseudo Lichess",
        saved: "Pseudos enregistrés",
      },
      analysis: {
        title: "Analyse",
        depth: "Profondeur d'analyse",
        depthHint:
          "Plus la profondeur est élevée, plus l'analyse est fiable et longue.",
        saved: "Profondeur enregistrée",
      },
      coach: {
        title: "Coach",
        model: "Modèle",
        saved: "Modèle enregistré",
        /** Shown without any model: the command is set in monospace. */
        noModel: {
          before: "Aucun modèle installé. Installe-en un avec ",
          command: "ollama pull qwen3:8b",
          after: ".",
        },
      },
      sounds: {
        title: "Sons",
        enabled: "Sons activés",
        saved: "Réglage enregistré",
      },
    },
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
