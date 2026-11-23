# Chess Trainer

Application locale d'entraînement aux échecs, pour un usage personnel : import de
parties, rapport d'analyse par Stockfish, explications d'un coach, et parties contre
un bot avec indices. Son ergonomie s'inspire de Chess.com, sans en reprendre aucun
élément protégé (ni logo, ni nom, ni pièces, ni personnage).

Tout s'exécute dans le navigateur : le moteur tourne dans un Web Worker, les données
restent dans IndexedDB, et le coach interroge un serveur Ollama local. Aucun compte
ni serveur distant n'est nécessaire. Seuls les imports Chess.com et Lichess
contactent leurs API publiques.

## Prérequis

- [Node.js](https://nodejs.org/) (développé avec la version 26)
- [pnpm](https://pnpm.io/) (développé avec la version 11)
- Un navigateur récent : **Chrome** ou **Firefox**, sur un écran d'au moins
  1024 px de large
- [Ollama](https://ollama.com/), **optionnel**, pour le coach. Il doit écouter sur
  `http://localhost:11434` (son adresse par défaut). Sans lui, l'application
  fonctionne entièrement et le coach se rabat sur des textes gabarits.

### Modèles Ollama recommandés

Testés pour un Mac M4 avec 16 Go de mémoire (voir `docs/COACH.md` §6) :

| Modèle             | Taille | Français | Remarque                        |
| ------------------ | ------ | -------- | ------------------------------- |
| **`qwen3:8b`**     | 5,2 Go | Bon      | Rapide. **Modèle par défaut.**  |
| `gemma3:12b`       | ≈ 8 Go | Très bon | Meilleure rédaction, plus lent. |
| `mistral-nemo:12b` | ≈ 7 Go | Très bon | Ton naturel.                    |
| `llama3.1:8b`      | 4,7 Go | Moyen    | Déconseillé pour le français.   |

```sh
ollama pull qwen3:8b
```

Le modèle se choisit dans **Réglages**, parmi les modèles installés. Si le modèle
choisi n'est plus installé, l'application prend `qwen3:8b`, sinon le premier modèle
par ordre alphabétique.

## Installation

```sh
pnpm install
```

`pnpm install` copie aussi le moteur Stockfish (build NNUE complet multithread,
fichiers `.js` et `.wasm`) depuis le paquet `stockfish` vers `public/stockfish/`.
Ce dossier n'est pas versionné.

## Lancement

### Développement

```sh
pnpm dev
```

L'application est servie sur <http://localhost:5173>.

### Build de production

```sh
pnpm build
pnpm preview
```

Le build est produit dans `dist/` et servi sur <http://localhost:4173>.

Dans les deux cas, Vite :

- envoie les en-têtes COOP/COEP (`Cross-Origin-Opener-Policy: same-origin`,
  `Cross-Origin-Embedder-Policy: require-corp`). Le moteur multithread en a besoin
  (`crossOriginIsolated === true`) ; sans eux, une bannière d'erreur s'affiche ;
- relaie `/ollama` vers `http://localhost:11434`, pour joindre Ollama sans
  problème de CORS.

Les données sont rangées dans l'IndexedDB du navigateur, propre à chaque origine :
`pnpm dev` (port 5173) et `pnpm preview` (port 4173) ont donc chacun leurs propres
parties et réglages.

### Scripts

| Commande         | Rôle                                         |
| ---------------- | -------------------------------------------- |
| `pnpm dev`       | serveur de développement                     |
| `pnpm build`     | vérification des types et build dans `dist/` |
| `pnpm preview`   | sert le build de production                  |
| `pnpm test`      | tests Vitest                                 |
| `pnpm lint`      | ESLint                                       |
| `pnpm typecheck` | vérification des types                       |
| `pnpm format`    | formatage Prettier                           |

Un hook pre-commit (lefthook) lance `lint`, `typecheck` et `test` à chaque commit.

## Fonctionnalités

### Import de parties (page Parties)

- **Coller un PGN** ou **téléverser des fichiers `.pgn`**, une ou plusieurs parties
  à la fois. Les doublons sont ignorés, et chaque partie refusée est signalée avec
  sa raison (coup illégal, variante non prise en charge…).
- **Chess.com et Lichess** : import par pseudo sur 1, 3 ou 12 mois, ou tout
  l'historique. Le bouton « Mettre à jour » ne récupère que les nouvelles parties.
- Liste filtrable par plateforme, cadence, résultat et période. Les filtres sont
  conservés dans l'URL. Une partie analysée affiche ta précision et le bouton
  « Voir le rapport ».
- Les pseudos de la page Réglages servent à reconnaître ta couleur et le résultat
  de chaque partie.

### Rapport d'analyse (page Analyse)

- Analyse de toutes les positions par Stockfish, à la profondeur choisie dans les
  réglages (14, 18 ou 22 ; 18 par défaut), en MultiPV 2. Les évaluations sont
  mises en cache : une réanalyse réutilise ce qui est déjà calculé.
- **Précision** de chaque camp (algorithme de Lichess) et **classification** de
  chaque coup : Brillant, Excellent, Meilleur coup, Très bon, Bon, Théorie, Forcé,
  Imprécision, Erreur, Gaffe, Occasion manquée (voir `docs/ANALYSIS.md`).
- Nom de l'ouverture (base lichess-org/chess-openings), compteurs par catégorie,
  graphique d'évaluation cliquable.
- Liste des coups en notation française, carte du coup courant avec la variante
  du meilleur coup, flèche du meilleur coup sur l'échiquier.
- Mode **Réessayer** : rejouer une position où tu t'es trompé, jusqu'à trouver un
  bon coup ; et **Voir le meilleur coup**.
- Navigation au clavier : ← → coup par coup, Début et Fin.

### Coach

- Le coach **ne calcule rien** : il reformule des faits établis par Stockfish et par
  du code déterministe (perte de win%, meilleur coup, variantes, pièces en prise,
  motifs tactiques : fourchette, clouage, enfilade, découverte, échec double, mat
  imminent, surcharge, menace de promotion, menace ignorée).
- Explication en streaming des imprécisions, erreurs, gaffes et occasions manquées,
  et une phrase pour les coups brillants et excellents.
- **Résumé de la partie** en tête du rapport, à la demande.
- Chaque réponse est contrôlée : un coup absent des faits, ou écrit en notation
  anglaise, la fait rejeter au profit d'un texte gabarit (« Explication
  simplifiée »). Même texte gabarit sans Ollama (« coach hors ligne »).
- Les explications sont mises en cache par partie, coup et modèle.

### Jouer contre le bot (page Jouer)

- 9 paliers, de Débutant (≈ 400) à Maximum (≈ 3500). Ces Elo sont indicatifs (voir
  `docs/BOT.md`).
- Couleur (Blancs, Noirs, Aléatoire) et cadence : sans pendule, 3+2, 5+0, 10+0,
  15+10, 30+0.
- **Indice en deux temps** : la pièce à jouer, puis la flèche du coup.
- **Annuler le coup**, **Abandonner**, barre d'évaluation masquable (masquée au
  départ).
- En fin de partie, la partie est enregistrée et « Voir le rapport d'analyse » lance
  son analyse. Le rapport indique le nombre d'indices et d'annulations.

### Problèmes (page Problèmes)

- 300 000 puzzles de la [base Lichess](https://database.lichess.org/#puzzles),
  copiés dans le navigateur à la première visite (quelques secondes).
- **Classement adaptatif** (Glicko-2, comme sur Lichess) et 5 niveaux de difficulté,
  de Très facile (−600) à Très difficile (+600).
- Choix d'un **thème** parmi 73 (fourchette, clouage, mat en 2, finales…).
- **Indice en deux temps** et **Voir la solution** ; un indice, une erreur ou la
  solution comptent comme un échec.
- À la fin : **Analyser** la position avec Stockfish, lien vers la partie d'origine
  sur Lichess.
- **Historique** : courbe du classement, réussite par thème, derniers puzzles à
  rejouer.

Détails dans [`docs/PUZZLES.md`](docs/PUZZLES.md).

### Échiquier (toutes les pages)

- **Clic droit** comme sur chess.com : glisser pour dessiner une flèche (coudée
  pour un saut de cavalier), cliquer pour colorer une case. Maj, Ctrl ou Alt
  changent la couleur ; refaire le même dessin l'efface, un clic gauche efface
  ceux de la position.
- Les dessins restent attachés à leur position : en y revenant, on les retrouve.

### Réglages

Pseudos Chess.com et Lichess, profondeur d'analyse, modèle Ollama (avec l'état de la
connexion), sons activés ou non. Chaque réglage est enregistré dès qu'il change.

## Architecture résumée

- **React + TypeScript strict + Vite**, gestionnaire de paquets pnpm.
- Échiquier **chessground**, règles **chessops**, moteur **Stockfish** (WASM) dans
  un Web Worker.
- `src/domain/` : logique d'échecs pure et testée (win%, précision, classification,
  ouvertures, SEE, motifs tactiques, faits du coach, règles du bot).
- `src/services/` : entrées-sorties (moteur, IndexedDB avec Dexie, imports, coach
  Ollama, sons).
- `src/stores/` : état Zustand des pages Analyse, Jouer et Problèmes.
- `src/components/`, `src/pages/` : interface en CSS Modules et variables CSS
  (thème sombre). Tous les textes sont dans `src/i18n/fr.ts`.

Documentation détaillée dans `docs/` :

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) : stack, structure, schéma
  IndexedDB
- [`docs/ANALYSIS.md`](docs/ANALYSIS.md) : win%, précision, classification,
  théorie
- [`docs/COACH.md`](docs/COACH.md) : faits, motifs tactiques, prompt, validation,
  repli
- [`docs/BOT.md`](docs/BOT.md) : niveaux, indices, pendule
- [`docs/UI.md`](docs/UI.md) : disposition, thème, textes, sons
- [`docs/PUZZLES.md`](docs/PUZZLES.md) : puzzles Lichess, classement, page
  Problèmes

Une page de diagnostic du moteur, absente de la navigation, est disponible sur
`/debug/moteur`.

### Mettre à jour les ouvertures

Les fichiers `data/openings/a.tsv` à `e.tsv` proviennent de
[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (voir
`data/openings/README.md`). L'index des positions utilisé par l'application,
`src/domain/openings.data.json`, est généré à la main :

```sh
node scripts/build-openings.mjs
```

Pour mettre à jour les ouvertures : remplacer les fichiers TSV par ceux du dépôt
source, relancer le script, puis commiter les TSV et le JSON généré.

### Mettre à jour les problèmes

Les fichiers de `public/puzzles/` sont générés à partir de l'export Lichess (voir
`data/puzzles/README.md`) :

```sh
curl -L -o data/puzzles/lichess_db_puzzle.csv.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
pnpm exec tsx scripts/build-puzzles.ts
```

Puis commiter `public/puzzles/`. À la visite suivante de la page Problèmes,
l'application voit la nouvelle version et réimporte les puzzles, sans toucher à
l'historique.

## Licences

Ce projet est distribué sous licence **GPL-3.0** (texte complet dans `LICENSE`), car
il intègre des composants sous cette licence :

| Composant                                                                   | Licence               |
| --------------------------------------------------------------------------- | --------------------- |
| [Stockfish](https://stockfishchess.org/) (paquet npm `stockfish`)           | GPL-3.0               |
| [chessground](https://github.com/lichess-org/chessground)                   | GPL-3.0 ou ultérieure |
| [chessops](https://github.com/niklasf/chessops)                             | GPL-3.0 ou ultérieure |
| Pièces **cburnett** (Colin M. L. Burnett), fournies avec chessground        | GPL-2.0 ou ultérieure |
| [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) | CC0 1.0               |
| [Base de puzzles Lichess](https://database.lichess.org/#puzzles)            | CC0 1.0               |
| Sons de [Kenney](https://kenney.nl/) (`public/sounds/LICENSE.md`)           | CC0 1.0               |

Les icônes de classification et de navigation sont dessinées pour ce projet.

## Limites connues

- Écran de bureau uniquement (au moins 1024 px de large), pas de version mobile.
  Navigateurs visés : Chrome et Firefox récents.
- Pas d'avatars ni d'images externes : l'en-tête COEP `require-corp` les bloquerait.
- Les classifications imitent l'esprit de Chess.com sans en connaître l'algorithme :
  les catégories peuvent différer de celles de Chess.com. Les précisions, elles,
  suivent l'algorithme publié de Lichess.
- Les noms d'ouvertures sont en anglais, comme dans la source.
- Les Elo du bot sont approximatifs (échelle des moteurs, pas Elo humain en ligne).
- L'analyse d'une partie prend du temps, davantage à profondeur 22, et dépend du
  nombre de cœurs du processeur.
- La qualité du coach dépend du modèle Ollama ; une réponse jugée invalide est
  remplacée par un texte gabarit, plus sobre.
- Le cache du coach ne tient pas compte de la profondeur d'analyse : après une
  réanalyse à une autre profondeur, les anciennes explications restent affichées.
- Les parties importées ne peuvent pas être supprimées depuis l'interface.
- Les imports Chess.com et Lichess dépendent de la disponibilité de leurs API et de
  leurs limites de requêtes.
