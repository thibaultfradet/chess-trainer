# Problèmes — VALIDÉ (plan validé le 2026-11-23)

Page « Problèmes » (`/problemes`) : puzzles de la base Lichess, classement adaptatif,
indices, solution, analyse avec Stockfish et historique. Les décisions PB10 à PB20
ont été prises à l'implémentation, au plus cohérent avec l'existant : **à relire**.

## 1. Données

- Source : export `lichess_db_puzzle.csv.zst` de https://database.lichess.org/
  (licence **CC0**), 6 193 530 puzzles à l'export du 2026-11-01. Chaque puzzle :
  identifiant, FEN, coups UCI, classement Glicko-2 et sa fiabilité (écart),
  popularité (−100 à 100), nombre de parties jouées, thèmes, lien vers la partie.
- Script `scripts/build-puzzles.ts` (lancé avec `tsx`), à relancer à la main après
  un nouvel export ; l'export reste hors du dépôt (`data/puzzles/*.zst`).
  - Lecture en deux passes, sans tout garder en mémoire. L'export est écrit par
    pzstd (un *skippable frame* avant chaque frame) : `node:zlib` le refuse, d'où
    `scripts/zstdFrames.ts`, qui décompresse les frames une à une (sans
    dépendance).
  - Chaque puzzle candidat est rejoué avec chessops (position et coups légaux) ;
    un thème inconnu arrête le script (il faut alors l'ajouter à la liste et le
    traduire).
- **Sélection de 300 000 puzzles** (`scripts/puzzleSelection.ts`, testée) :
  - filtre principal : écart ≤ 80, popularité ≥ 90, au moins 1 000 parties ;
    filtre assoupli (écart ≤ 90, popularité ≥ 80, au moins 300 parties) pour les
    tranches extrêmes, où le filtre principal ne suffit pas ;
  - classements de 400 à 2 999, en 13 tranches de 200 points, réparties aussi
    également que possible ; ce que les tranches maigres ne peuvent pas fournir va
    aux autres ;
  - chaque thème garde au moins 1 000 puzzles, ou tous ses candidats (« Égalité » :
    253, « Sous-promotion » : 690) ;
  - à qualité égale : popularité, puis nombre de parties, puis ordre du fichier.
    Le résultat est identique d'une exécution à l'autre.
- Sortie dans `public/puzzles/` (versionnée, ≈ 48 Mo) : `puzzles-0400.json` …
  `puzzles-2800.json`, un puzzle par ligne
  `[id, fen, coups, classement, écart, thèmes, partie]`, triés par identifiant ;
  `index.json` donne la `version` (empreinte du contenu) et le nombre de puzzles
  par fichier.

## 2. Déroulement d'un puzzle et classement

- La FEN Lichess est la position **avant** le coup de l'adversaire : il joue le
  1er coup de la ligne, puis l'utilisateur joue les coups impairs et l'adversaire
  répond avec les coups pairs.
- **Classement Glicko-2**, comme sur Lichess : départ à 1500, écart 500, volatilité
  0,09, τ = 0,75 ; écart borné entre 45 et 500. Chaque tentative est une partie
  contre le puzzle, dont le classement (celui de Lichess) ne change pas.
- **Choix du puzzle** : classement visé = classement de l'utilisateur + décalage de
  la difficulté (PB1), borné à 400–2 999 ; recherche dans ±100 points, puis ±200,
  ±300… jusqu'à couvrir tous les classements ; tirage au hasard parmi les puzzles
  du thème choisi jamais tentés (ni montrés depuis l'ouverture de la page).

## 3. Stockage (IndexedDB, version 2 du schéma)

| Table | Clé | Index | Contenu |
|---|---|---|---|
| `puzzles` | `id` | rating, `*themes` | puzzles de `public/puzzles/` |
| `puzzleAttempts` | `++id` | puzzleId, playedAt | tentatives classées : date, réussite, cause de l'échec (`mistake`, `hint`, `solution`), classement et thèmes du puzzle, classement avant et après |

Réglages : `puzzleRating`, `puzzleDifficulty`, `puzzleTheme` (null = tous),
`puzzleDataset` (version importée).

Import à la première visite de la page, avec une barre de progression ; s'il est
interrompu, il recommence au début (la version n'est enregistrée qu'à la fin). Une
nouvelle `version` vide la table `puzzles` et réimporte, sans toucher aux
tentatives.

## 4. Interface

- Entrée « Problèmes » dans la barre latérale, après « Jouer ».
- Plateau orienté du côté qui doit trouver le coup, sans bandeaux joueurs ; barre
  d'évaluation masquée (sa place est gardée), visible en mode Analyser.
- Panneau droit, onglets **Problème** et **Historique** :
  - Problème : classement, difficulté (5 niveaux), thème (liste groupée), puis la
    consigne et « Indice », « Voir la solution », ⟲ ; à la fin : « Réussi ! » ou
    « Raté » et la variation du classement, le classement du puzzle, ses thèmes,
    « Problème suivant » (principal), « Analyser », ⟲ et le lien « Voir la partie
    sur Lichess ».
  - Historique : classement, nombre de problèmes tentés et courbe du classement
    (SVG maison) ; réussite par thème (à partir de 5 tentatives, points faibles en
    premier) ; 50 derniers problèmes (✓/✗, date, classement du puzzle, variation)
    avec « Rejouer ».

## Décisions validées (2026-11-23)

- **Démarche** : données et page en une fois.
- **Quantité** : 300 000 puzzles ; fichiers générés **versionnés** ; stockage
  **IndexedDB**.
- **Difficulté** : classement adaptatif + sélecteur de difficulté.
- **Thèmes** : mélange par défaut, un thème au choix.
- **Erreur** : comme sur Lichess (échec, coup annulé, on peut continuer).
- **Indices** : en deux temps, comptés comme un échec.
- **Nom** : « Problèmes », route `/problemes`.
- **Après le puzzle** : suivant + analyse + lien vers la partie.
- **Historique** : classement, courbe, réussite par thème, derniers puzzles.
- **Coach** : plus tard.
- **PB1.** Cinq niveaux : Très facile −600, Facile −300, Normal, Difficile +300,
  Très difficile +600.
- **PB2.** Coup de l'adversaire joué 500 ms après l'affichage, ses réponses aussi ;
  mauvais coup annulé après 600 ms.
- **PB3.** Échec enregistré dès le 1er mauvais coup, indice ou « Voir la
  solution » ; quitter avant toute erreur n'enregistre rien.
- **PB4.** Thèmes cachés pendant le puzzle, affichés à la fin.
- **PB5.** Rejouer depuis l'historique ne change pas le classement et n'est pas
  enregistré.
- **PB6.** Sons des coups existants, « coup refusé » sur un mauvais coup, pas de
  son de fin.
- **PB7.** Les 73 thèmes traduits et groupés (Phase, Objectif, Motifs, Mats
  nommés, Finales, Longueur, Origine), libellés dans `src/i18n/fr.ts`.
- **PB8.** Commits avec les seuls types du skill `/commit` (`feat`, `fix`,
  `chore`, `style`) : la documentation et les tests passent en `chore`.
- **PB9.** Dates des commits étalées du 16 au 23 novembre 2026, en soirée.

## Décisions (2026-11-23) : implémentation, à relire

- **PB10.** Tout coup qui fait mat est accepté, à n'importe quel moment de la
  ligne (règle Lichess), pas seulement au dernier coup.
- **PB11.** « Analyser » part de la position donnée à l'utilisateur (après le
  1er coup de l'adversaire) : coups libres des deux camps, flèche verte et
  « Meilleur coup : Cf3 (+1.3) » à la profondeur des Réglages, « Annuler le
  coup » et « Retour au problème ». « Partie terminée. » sur un mat ou un pat.
- **PB12.** Changer la difficulté ou le thème charge aussitôt un nouveau puzzle ;
  le puzzle en cours, sans erreur, est abandonné sans être enregistré (PB3).
- **PB13.** « Voir la solution » joue le reste de la ligne, un coup toutes les
  500 ms ; il n'est possible qu'une fois le 1er coup de l'adversaire joué.
- **PB14.** Icône de navigation : une cible (le coup à trouver), dessinée par nous.
- **PB15.** Pas de période de classement : l'écart n'augmente pas avec le temps
  (Lichess le fait après une longue absence).
- **PB16.** Textes : « Trouve le meilleur coup pour les Blancs. », « Bon coup !
  Continue. », « Ce n'est pas le bon coup. Réessaie. » (en rouge), « Voici la
  solution. », « Problème classé 1407 », « Problème rejoué : le classement ne
  change pas. », « Plus aucun problème pour cette difficulté et ce thème. »,
  « Préparation des problèmes… 42 % » et « Une seule fois : les problèmes sont
  copiés dans le navigateur. », « Impossible de charger les problèmes. » avec
  « Réessayer ».
- **PB17.** Variation du classement sur les classements arrondis : « +12 »,
  « −9 », « ±0 », en vert ou en rouge.
- **PB18.** Entre deux puzzles, la position précédente reste affichée pendant la
  recherche (pas de clignotement).
- **PB19.** Difficulté sur une ligne : chaque niveau prend la largeur de son
  libellé, en 12 px.
- **PB20.** Puzzle déjà vu : jamais reproposé s'il a été tenté ; un puzzle
  seulement affiché ne revient pas avant la prochaine ouverture de la page.
