# Chess Trainer

Application locale d'entraînement aux échecs, exécutée entièrement dans le
navigateur.

## Prérequis

- [Node.js](https://nodejs.org/) (développé avec la version 26)
- [pnpm](https://pnpm.io/) (développé avec la version 11)
- [Ollama](https://ollama.com/) (optionnel, pour le coach), sur
  `http://localhost:11434`

## Démarrage

```sh
pnpm install
pnpm dev
```

`pnpm install` copie le moteur Stockfish dans `public/stockfish/`. Le moteur
multithread exige que la page soit isolée (`crossOriginIsolated === true`) : le
serveur de Vite envoie les en-têtes COOP/COEP nécessaires.

## Scripts

| Commande         | Rôle                             |
| ---------------- | -------------------------------- |
| `pnpm dev`       | serveur de développement         |
| `pnpm build`     | build de production dans `dist/` |
| `pnpm preview`   | sert le build de production      |
| `pnpm test`      | tests Vitest                     |
| `pnpm lint`      | ESLint                           |
| `pnpm typecheck` | vérification des types           |
| `pnpm format`    | formatage Prettier               |

## Ouvertures

Les fichiers `data/openings/a.tsv` à `e.tsv` proviennent de
[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)
(CC0, voir `data/openings/README.md`). L'index des positions utilisé par
l'application, `src/domain/openings.data.json`, est généré à la main :

```sh
node scripts/build-openings.mjs
```

Pour mettre à jour les ouvertures : remplacer les fichiers TSV par ceux du dépôt
source, relancer le script, puis commiter les TSV et le JSON généré.
