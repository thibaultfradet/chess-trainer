# Problèmes (base de puzzles Lichess)

Les fichiers de `public/puzzles/` sont générés à partir de l'export
`lichess_db_puzzle.csv.zst` de la [base de données Lichess](https://database.lichess.org/#puzzles)
(export du 2026-11-01 : 6 193 530 puzzles).

Licence : **CC0 1.0 Universal** (domaine public), texte complet dans
`COPYING.txt`.

L'export (310 Mo) n'est pas versionné. Pour régénérer les fichiers :

1. télécharger `https://database.lichess.org/lichess_db_puzzle.csv.zst` dans ce
   dossier ;
2. lancer `pnpm exec tsx scripts/build-puzzles.ts`.

Le script garde 300 000 puzzles (critères dans `docs/PUZZLES.md` §1) et écrit
un fichier par tranche de 200 points de classement, plus `index.json`.
