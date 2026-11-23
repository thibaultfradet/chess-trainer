# chess-trainer

Application locale d'entraînement aux échecs (analyse de parties, coach, bot avec
indices), inspirée de l'ergonomie de Chess.com sans en copier aucun élément protégé.
Usage personnel, exécutée entièrement dans le navigateur.

## RÈGLE ABSOLUE : poser des questions

L'objectif est un résultat aussi proche de la perfection que possible. Donc :

- Pour TOUTE question, même minime, et pour tout doute, tu t'arrêtes et tu demandes
  avant de continuer. Jamais de supposition silencieuse.
- Cela inclut les choix de librairies, les seuils, les couleurs, les textes de
  l'interface, le comportement d'un bouton, la structure des fichiers, etc.
- Quand tu poses une question, propose les options possibles avec leurs avantages et
  inconvénients, et indique ta recommandation.
- Regroupe les questions par lot quand c'est possible plutôt qu'une à la fois.
- Avant de coder chaque phase, présente un plan détaillé et attends la validation.

### Agents headless (Claude Kanban)

Le plan du ticket et les documents de `docs/` font foi : ils ont été validés.
Pour tout point qu'ils ne couvrent pas explicitement, l'agent s'arrête et pose la
question (Stand by) avec options, avantages/inconvénients et recommandation. Il ne
tranche jamais seul, même pour un détail.

## Documents de référence

- `docs/ARCHITECTURE.md` : stack, structure, phases et découpage en tickets
- `docs/ANALYSIS.md` : win%, précision, classification des coups, théorie
- `docs/COACH.md` : faits, motifs tactiques, prompt, modèles Ollama, repli
- `docs/BOT.md` : niveaux du bot, indices, pendule
- `docs/UI.md` : disposition, thème, textes et identité visuelle
- `docs/PUZZLES.md` : puzzles Lichess, classement, page Problèmes

Un document marqué « PROPOSITION » n'est pas encore validé : ne rien coder qui en
dépende.

## Stack (validée)

- React + TypeScript (strict) + Vite, gestionnaire de paquets **pnpm**
- Échiquier : **chessground** (GPL-3.0) ; règles : **chessops** (GPL-3.0)
- Moteur : paquet npm `stockfish` (GPL-3.0), build **NNUE complet multithread**, dans
  un Web Worker ; en-têtes COOP/COEP configurés dans Vite (dev et preview)
- Théorie : **lichess-org/chess-openings** (CC0), embarqué
- Coach : Ollama via **proxy Vite** (`/ollama` → `http://localhost:11434`)
- Styles : **CSS Modules + variables CSS** (thème sombre)
- Données : **Dexie** (IndexedDB) ; état : **Zustand**
- Graphique d'évaluation : **SVG maison**
- Qualité : **Vitest**, ESLint, Prettier, hook pre-commit **lefthook**
  (lint + typecheck + tests)
- Jeu de pièces libre de droits (cburnett) ; aucun logo, nom, pièce ou personnage
  de Chess.com.
- Interface en français.

## Git

- Commits atomiques, un sujet par commit, message `<type>: <message>`
  (feat, fix, refactor, test, docs, chore, style, perf).
- Ne jamais pousser : le push est fait depuis le board.
- Pistes parallèles : chaque piste travaille dans son worktree sur sa propre branche ;
  la fusion dans `main` est faite par un ticket « Intégration » dédié.
