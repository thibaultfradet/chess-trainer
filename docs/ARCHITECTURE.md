# Architecture — VALIDÉ

## Vue d'ensemble

```
┌──────────────────────────── Navigateur (localhost, Vite) ────────────────────────────┐
│  UI React (pages, composants)                                                         │
│     │                     │                        │                                  │
│  Stores Zustand     Services                   Domaine pur (TS, testé)                │
│  (analyse, jeu)     ├─ engine/  ──► Web Worker Stockfish (WASM, NNUE, threads)       │
│                     ├─ db/      ──► IndexedDB (Dexie)                                 │
│                     ├─ import/  ──► api.chess.com, lichess.org (fetch direct, CORS ok)│
│                     └─ coach/   ──► /ollama (proxy Vite) ──► localhost:11434          │
│                    domain/: winPercent, accuracy, classify, tactics, facts, openings  │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

Principe : toute la logique d'échecs non triviale vit dans `src/domain/` sous forme de
**fonctions pures** (entrées : FEN/coups/évaluations, sorties : données typées), testées
unitairement. Les services font les entrées/sorties ; l'UI ne fait qu'afficher.

## Structure des fichiers

```
src/
  main.tsx
  app/            App.tsx (routes), AppLayout, Sidebar, useOllamaStatus, useOllamaModels
  pages/          AnalysisPage, GamesPage, PlayPage, PuzzlesPage, SettingsPage,
                  EngineDebugPage
  i18n/           fr.ts (textes de l'interface), notation.ts (notation française)
  components/
    board/        Board (wrapper chessground), BoardArea, EvalBar, PlayerStrip,
                  annotations (flèches et cases au clic droit)
    analysis/     AnalysisPanel, ReviewPanel, ReportSummary, MoveList, EvalGraph,
                  MoveCard, RetryPanel, NavigationBar, CoachText, CoachSummary
    games/        ImportModal, ApiImportForm, ImportSummaryView, GamesFilterBar,
                  GamesTable, gameFilters, gameFormat
    play/         SetupPanel, TierList, GamePanel, PlayMoveList, Clock,
                  ResultActions, useLeaveGuard
    common/       Button, Modal, Tabs, SegmentedControl, Switch, NavIcon,
                  IsolationBanner…
  icons/          icônes de classification (SVG maison)
  domain/
    winPercent.ts accuracy.ts classify.ts openings.ts material.ts see.ts
    position.ts retry.ts types.ts
    openings.data.json  index des ouvertures, généré par scripts/build-openings.mjs
    tactics/      un fichier par motif + index.ts, lines.ts, types.ts
    facts.ts      construction des faits d'un coup pour le coach
    gameFacts.ts  construction des faits d'une partie (résumé du coach)
    play/         tiers, clock, gameEnd, hint, undo, pgn (partie contre le bot)
    puzzles/      themes, dataset (format des fichiers), solution, rating
                  (Glicko-2), selection, history (page Problèmes)
  services/
    engine/       stockfishWorker.ts (lance le Worker Stockfish), EngineClient.ts
                  (file d'attente UCI typée), EnginePool.ts (moteurs en
                  parallèle de l'analyse), uciParser.ts
    analysis/     analyzeGame.ts (pipeline d'analyse et cache)
    db/           schema.ts (Dexie), repositories (*Repo.ts)
    import/       pgn.ts, importGames.ts, chesscom.ts, lichess.ts, http.ts,
                  apiImport.ts, sync.ts, usernames.ts
    coach/        ollamaClient.ts, prompt.ts, fallback.ts, validate.ts,
                  explainMove.ts, summarizeGame.ts
    play/         botGame.ts (enregistrement des parties contre le bot)
    puzzles/      importPuzzles.ts (copie de public/puzzles/ dans IndexedDB),
                  findPuzzle.ts (choix du puzzle suivant)
    sound/        sons des coups
  stores/         analysisStore, playStore, puzzleStore
  styles/         variables.css (tokens du thème), global.css
public/
  stockfish/      stockfish-<version>.js et .wasm (réseau NNUE intégré), copiés
                  depuis node_modules par scripts/copy-stockfish.mjs (postinstall),
                  non versionnés
  sounds/         sons CC0 et LICENSE.md
  puzzles/        puzzles Lichess sélectionnés, générés par
                  scripts/build-puzzles.ts (docs/PUZZLES.md §1), versionnés
scripts/          copy-stockfish.mjs, build-openings.mjs, build-puzzles.ts
                  (+ puzzleSelection.ts, zstdFrames.ts)
data/openings/    TSV lichess chess-openings (a.tsv … e.tsv), COPYING.txt, README.md
data/puzzles/     COPYING.txt, README.md ; l'export Lichess (.zst) n'est pas
                  versionné
docs/
```

Les pièces cburnett ne sont pas copiées dans `public/` : elles viennent de la
feuille de style `@lichess-org/chessground/assets/chessground.cburnett.css`.

## Points techniques

- **COOP/COEP** : `Cross-Origin-Opener-Policy: same-origin` et
  `Cross-Origin-Embedder-Policy: require-corp` dans `server.headers` et
  `preview.headers` de Vite. Vérification au démarrage : `crossOriginIsolated === true`,
  sinon bannière d'erreur explicite.
  ⚠️ Avec `require-corp`, les `fetch` vers api.chess.com / lichess.org restent permis
  (requêtes CORS), mais les images externes (avatars) seraient bloquées : on n'en
  affiche pas (décision Q3).
- **Moteur** : un `EngineClient` par instance de Worker. File d'attente de commandes
  UCI, annulation (`stop`), parsing `info … multipv … score cp|mate … pv …` vers des
  types. Options par défaut : `Threads = max(1, hardwareConcurrency - 1)`,
  `Hash = 256`, `UCI_ShowWDL = false`. L'analyse reste en `MultiPV = 2` sur chaque
  position (décision P2 de `ANALYSIS.md`). Un client peut être créé avec ses propres
  options, appliquées dès l'initialisation à la place des valeurs par défaut : la
  mémoire d'un moteur WebAssembly ne diminue jamais, un `Hash` par défaut alloué puis
  réduit resterait occupé.
  Deux instances pendant le jeu contre le bot : une bridée (bot) et une à pleine force
  (barre d'évaluation et indices).
- **Pool de moteurs de l'analyse** (`EnginePool`, décision P1 de `ANALYSIS.md`) :
  4 instances, `Threads = 2` et `Hash = 128` chacune, créées et initialisées en
  parallèle au lancement de l'analyse. Une seule file de travail : chaque position va
  au premier moteur libre et y est cherchée en MultiPV 2 ; les résultats sont rangés
  par position et la progression compte les positions terminées, dans n'importe quel
  ordre. `stop()` arrête toutes les recherches et vide la file ; l'annulation arrête
  tout le pool, sans écriture dans `analyses`. Une erreur d'un moteur arrête les
  autres et fait échouer l'analyse.
- **Libération des moteurs** (page d'analyse) : une fois l'analyse finie ou annulée,
  la page ne garde qu'un moteur du pool, pour le mode « Réessayer », le coach et la
  menace ignorée, et libère les 3 autres. Ce moteur rejoint le pool d'une analyse
  relancée. Après une erreur, tous les moteurs sont libérés. Sans moteur gardé (partie
  déjà analysée), ces usages créent un moteur avec les options par défaut. Tout est
  libéré en quittant la page.
- **Évaluations** : toujours stockées du point de vue des Blancs ; le domaine les
  convertit au point de vue du joueur au trait.
- **Cache** : clé d'analyse = `identifiant de la partie + profondeur + version de
  l'algorithme` (`ALGO_VERSION`). Une nouvelle version des seuils invalide les classifications, mais
  pas les évaluations brutes, qui sont stockées séparément.

## Schéma IndexedDB (Dexie)

| Table | Clé | Index | Contenu |
|---|---|---|---|
| `games` | `id` : `chesscom:<id>` ou `lichess:<id>` (import API), `pgn:<SHA-256>` (import manuel : en-têtes White, Black, Date, Result et coups SAN de la ligne principale), `bot:<uuid>` (partie contre le bot) | platform, timeClass, result, playedAt, userColor | métadonnées + PGN |
| `evaluations` | `[fen+depth]` (FEN sans le numéro de coup complet, 6ᵉ champ ; compteur des 50 coups conservé) | — | lignes MultiPV brutes du moteur |
| `analyses` | `[gameId+depth+algoVersion]` | gameId | classification, précision, compteurs |
| `coachTexts` | `[gameId+ply+model]` | — | explications générées ; `ply = -1` pour le résumé de la partie (COACH C33) |
| `settings` | `key` | — | réglages utilisateur |
| `puzzles` (v2) | `id` | rating, `*themes` | puzzles Lichess (docs/PUZZLES.md §3) |
| `puzzleAttempts` (v2) | `++id` | puzzleId, playedAt | tentatives classées des puzzles |

## Phases et découpage en tickets

Légende : **S** = séquentiel sur `main` (projet board `chess-trainer`) ;
**P** = piste parallèle (worktree + branche, projet board dédié).

### Phase 0 — Cadrage (cette session)
- Repo, CLAUDE.md, docs validés, maquette UI validée.

### Phase 1 — Fondations (S)
1. **Scaffold** : Vite + React + TS strict, pnpm, ESLint/Prettier, Vitest, lefthook,
   COOP/COEP, proxy Ollama, arborescence, `variables.css`, routes vides.
2. **Domaine d'analyse** : `winPercent`, `accuracy`, `classify`, `openings` (indexation
   du TSV) + tests unitaires exhaustifs. Aucune UI.
3. **Moteur** : Worker Stockfish + `EngineClient` typé + tests du parseur UCI.
4. **Échiquier et coque UI** : wrapper chessground, pièces cburnett, barre
   d'évaluation, layout sombre selon `docs/UI.md`, sons, icônes de classification.

### Phase 2 — MVP rapport d'analyse (S)
5. **Import PGN manuel + stockage Dexie** (coller / téléverser, liste minimale).
6. **Pipeline d'analyse** : analyse de toutes les positions, progression, cache.
7. **Rapport** : précision, compteurs, liste des coups annotée, graphique cliquable,
   navigation clavier, meilleur coup et variante, mode « Réessayer ».

### Phase 3 — Pistes parallèles (P), à partir du `main` de fin de phase 2
- **Piste A — Import API** : Chess.com + Lichess, liste complète et filtres.
- **Piste B — Coach** : motifs tactiques (+ tests), faits, client Ollama, validation
  de sortie, repli, UI du coach.
- **Piste C — Bot** : partie contre Stockfish bridé, pendule, indices en deux temps,
  annulation, barre masquable, rapport en fin de partie.
- **Intégration** (S) : un ticket par piste terminée ; il fusionne la branche dans
  `main`, résout les conflits, lance les tests.

### Phase 4 — Finitions (S)
- Réglages (profondeur, modèle Ollama, sons, thème du plateau), polish des animations,
  accessibilité clavier, README.

## Décisions (validées le 2026-10-24)

- **Q1. Routage** : react-router (MIT). Routes : `/parties`, `/analyse/:gameId`,
  `/jouer`, `/reglages` ; `/` redirige vers `/parties`. `/problemes` ajoutée le
  2026-11-23 (docs/PUZZLES.md). Une page de diagnostic du
  moteur, `/debug/moteur`, n'est pas liée dans la navigation.
- **Q2. Langue** : identifiants et commentaires en anglais ; textes de l'interface
  en français, centralisés dans `src/i18n/fr.ts` (objet typé, sans lib i18n).
- **Q3. COEP** : `require-corp`, pas d'avatars ni d'images externes.
- **Q4. Navigateurs** : Chrome et Firefox (versions récentes).
- **Q5.** Le proxy `/ollama` est aussi déclaré pour `vite preview` (décision du
  2026-10-24, piste Coach, option recommandée à relire).
