# Architecture — PROPOSITION (en attente de validation)

## Vue d'ensemble

```
┌──────────────────────────── Navigateur (localhost, Vite) ────────────────────────────┐
│  UI React (pages, composants)                                                         │
│     │                     │                        │                                  │
│  Stores Zustand     Services                   Domaine pur (TS, testé)                │
│  (partie, analyse,  ├─ engine/  ──► Web Worker Stockfish (WASM, NNUE, threads)       │
│   réglages)         ├─ db/      ──► IndexedDB (Dexie)                                 │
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
  app/            App.tsx, routes, layout global
  pages/          AnalysisPage, GamesPage, PlayPage, SettingsPage
  components/
    board/        Board (wrapper chessground), EvalBar, MoveArrows
    analysis/     ReportSummary, MoveList, EvalGraph, MoveCard, RetryPanel
    coach/        CoachBubble
    play/         Clock, HintButton, PlayControls
    common/       Button, Icon, Tabs, Modal…
  icons/          icônes de classification (SVG maison)
  domain/
    winPercent.ts accuracy.ts classify.ts openings.ts material.ts
    tactics/      un fichier par motif + index.ts
    facts.ts      construction des faits pour le coach
  services/
    engine/       stockfish.worker.ts, EngineClient.ts (file d'attente UCI typée)
    db/           schema.ts (Dexie), repositories
    import/       chesscom.ts, lichess.ts, pgn.ts
    coach/        ollamaClient.ts, prompt.ts, fallback.ts, validate.ts
    sound/        sons des coups
  stores/         gameStore, analysisStore, settingsStore, playStore
  styles/         variables.css (tokens du thème), global.css
public/
  stockfish/      fichiers .js/.wasm/.nnue copiés depuis node_modules
  pieces/cburnett/
  sounds/
data/openings/    TSV lichess chess-openings (a.tsv … e.tsv)
docs/
```

## Points techniques

- **COOP/COEP** : `Cross-Origin-Opener-Policy: same-origin` et
  `Cross-Origin-Embedder-Policy: require-corp` dans `server.headers` et
  `preview.headers` de Vite. Vérification au démarrage : `crossOriginIsolated === true`,
  sinon bannière d'erreur explicite.
  ⚠️ Avec `require-corp`, les `fetch` vers api.chess.com / lichess.org restent permis
  (requêtes CORS), mais les images externes (avatars) seraient bloquées : on n'en
  affiche pas, ou on passe en `credentialless` (question ouverte Q3).
- **Moteur** : un `EngineClient` par instance de Worker. File d'attente de commandes
  UCI, annulation (`stop`), parsing `info … multipv … score cp|mate … pv …` vers des
  types. Options : `Threads = max(1, hardwareConcurrency - 1)`, `Hash = 256`,
  `MultiPV = 2` pour l'analyse.
  Deux instances pendant le jeu contre le bot : une bridée (bot) et une à pleine force
  (barre d'évaluation et indices).
- **Évaluations** : toujours stockées du point de vue des Blancs ; le domaine les
  convertit au point de vue du joueur au trait.
- **Cache** : clé d'analyse = `hash(PGN normalisé) + profondeur + version de
  l'algorithme`. Une nouvelle version des seuils invalide les classifications, mais
  pas les évaluations brutes, qui sont stockées séparément.

## Schéma IndexedDB (Dexie)

| Table | Clé | Index | Contenu |
|---|---|---|---|
| `games` | `id` (plateforme:idSource ou hash PGN) | platform, timeClass, result, playedAt, userColor | métadonnées + PGN |
| `evaluations` | `[fen+depth]` | — | lignes MultiPV brutes du moteur |
| `analyses` | `[gameId+depth+algoVersion]` | gameId | classification, précision, compteurs |
| `coachTexts` | `[gameId+ply+model]` | — | explications générées |
| `settings` | `key` | — | réglages utilisateur |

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

## Questions ouvertes

- **Q1. Routage** : react-router (MIT, URLs partageables, retour arrière navigateur)
  ou simple état d'onglet (zéro dépendance) ? *Recommandation : react-router.*
- **Q2. Langue du code** : identifiants et commentaires en anglais, UI en français ?
  *Recommandation : oui (standard, et les API chessops sont en anglais).*
- **Q3. COEP** : `require-corp` (strict) ou `credentialless` (autorise les images
  externes sans CORP, compatible Chrome/Firefox, pas Safari < 18) ?
  *Recommandation : `require-corp`, sans avatars externes.*
- **Q4. Navigateur cible** : Chrome uniquement, ou aussi Firefox/Safari ?
  *Recommandation : Chrome et Firefox.*
