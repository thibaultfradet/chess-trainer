# Jouer contre le bot — VALIDÉ

## 1. Niveaux

Paliers (décision H3) : **≈ 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000,
2200**, plus **Maximum**. Les Elo affichés suivent l'**échelle Lichess** (H2) et
sont présentés sous la forme « ≈ 1200 », avec la légende « Elo approximatif,
échelle Lichess. ». Palier par défaut : ≈ 1000 (H6). Nom du bot dans le PGN des
nouvelles parties : « Bot ≈ 1200 (Lichess) », ou « Stockfish (Maximum) » ; les
parties déjà enregistrées gardent leur nom.

### Méthode : erreurs humaines (H1)

Stockfish, même à son niveau le plus bas (`Skill Level 0`, `UCI_Elo 1320`), joue
comme un humain de 1200-1500 et ne laisse jamais une pièce en prise. Les paliers
≈ 400 à ≈ 2200 n'utilisent donc plus le bridage du moteur :

1. Le moteur du bot, à pleine force (`UCI_LimitStrength false`, `Skill Level 20`),
   calcule des coups candidats avec leur perte de win% par rapport au meilleur
   (formule de `ANALYSIS.md` §1) :
   - paliers ≤ 1200 : `MultiPV` = nombre de coups légaux (tous les coups, pour
     pouvoir laisser une pièce en prise), `go depth 8` ;
   - paliers 1400 à 2200 : `MultiPV 8`, `go depth 12`.
2. Le bot tire une catégorie de qualité selon les probabilités de son palier :
   Meilleur / Très bon (perte ≤ 2), Bon (2-5), Imprécision (5-10), Erreur (10-20),
   Gaffe (> 20), les bandes de la classification.
3. Il joue un candidat de cette catégorie, tiré uniformément (`humanMove.ts`).

Le palier **Maximum** reste Stockfish à pleine force, `go movetime 2000`, sans
couche d'erreurs.

Temps de calcul d'un coup mesuré dans Chrome sur M4 (9 threads, table de hachage
vide, 5 positions de 20 à 48 coups légaux) : 39 à 184 ms pour la profondeur 8 avec
tous les coups, 45 à 473 ms pour la profondeur 12 en MultiPV 8, sous la limite de
1,5 s fixée par le ticket.

### Cibles (H5, validées le 2026-10-25)

Jeu des humains de Lichess, mesuré avec **notre** classification (seuils de
`ANALYSIS.md` §3 et précision Lichess) :

| Palier | Précision moyenne | Imprécisions / 40 coups | Erreurs / 40 coups | Gaffes / 40 coups | Occasions manquées / 40 coups | Joueurs mesurés |
|---|---|---|---|---|---|---|
| ≈ 400 | 61,9 | 3,8 | 2,3 | 3,3 | 1,1 | extrapolé (H8) |
| ≈ 600 | 64,8 | 3,8 | 2,3 | 3,0 | 1,0 | 846 |
| ≈ 800 | 66,9 | 3,7 | 2,3 | 2,8 | 0,9 | 3 244 |
| ≈ 1000 | 70,6 | 3,6 | 2,2 | 2,3 | 0,8 | 7 382 |
| ≈ 1200 | 73,2 | 3,7 | 2,2 | 2,1 | 0,7 | 7 680 |
| ≈ 1400 | 75,5 | 3,6 | 2,1 | 1,8 | 0,6 | 7 869 |
| ≈ 1600 | 77,5 | 3,6 | 2,0 | 1,6 | 0,5 | 8 413 |
| ≈ 1800 | 79,7 | 3,5 | 1,9 | 1,4 | 0,5 | 8 309 |
| ≈ 2000 | 81,7 | 3,3 | 1,7 | 1,2 | 0,4 | 7 763 |
| ≈ 2200 | 84,1 | 3,0 | 1,5 | 1,0 | 0,3 | 3 903 |

**Source** : base open data Lichess,
<https://database.lichess.org/standard/lichess_db_standard_rated_2026-09.pgn.zst>,
400 premiers Mo du fichier : 1 229 984 parties, dont 124 674 avec l'analyse du
serveur (`[%eval]`). Aucun tableau officiel de Lichess n'existe ; les sources
publiées trouvées sont des billets de blog ou portent sur Chess.com, par exemple
<https://lichess.org/@/jk_182/blog/looking-at-the-quality-of-rapid-and-blitz-games/X7XQmLgl>.

**Méthode** (`scripts/lichess-targets.ts`) :
- parties Rapide et Classique (H7), cadence estimée comme Lichess
  (`base + 40 × incrément`) ; parties abandonnées sans jouer exclues ; au moins
  20 demi-coups ;
- chaque partie est classée par `classifyGame`, avec les évaluations du serveur
  Lichess (le meilleur coup et la 2ᵉ ligne étant inconnus, Brillant et Excellent
  ne sont pas détectés, ce qui ne change ni la précision ni les compteurs) ;
- chaque joueur est rangé par son propre Elo, à ± 100 du palier ;
- précision : moyenne des précisions par partie ; compteurs : total ramené à
  40 coups non forcés du joueur, coups de théorie compris ;
- une Occasion manquée remplace une Erreur ou une Gaffe (`ANALYSIS.md` §6) : elle
  n'est pas comptée dans les gaffes, ni ici ni à la calibration ;
- ≈ 400 : le plancher de Lichess aplatit les données (400 ≈ 600 ≈ 65 %, 106
  joueurs seulement) ; la cible prolonge la pente de ≈ 600 à ≈ 1000 (H8).

La mesure du tableau a gardé au plus 7 200 joueurs par palier et par cadence ;
le script, qui les garde tous, donne les mêmes valeurs à 0,2 point près.

Limites : seules ~10 % des parties ont une analyse du serveur (joueurs qui la
demandent) ; Lichess analyse plus profondément que la calibration (profondeur 14).

### Calibration (H4)

`scripts/calibrate-bots.ts` (lancé avec `tsx`) fait jouer le bot contre lui-même,
puis analyse les parties avec `classifyGame` en profondeur 14. Critères bloquants :
**± 0,5 gaffe pour 40 coups** de la cible, et **± 3 points de précision** aux
paliers ≈ 400 à ≈ 1200, **± 1,5 point** aux paliers ≈ 1400 à ≈ 2200 ; les
imprécisions et erreurs sont de simples repères (H9, H26). Les paliers sont
**strictement ordonnés** : la précision croît strictement d'un palier au suivant,
les gaffes décroissent ou restent égales (H26).

Paramètres retenus (`HUMAN_TIER_PROBABILITIES` de `tiers.ts`) et mesures, sur
40 parties du bot contre lui-même par palier, 8 moteurs × 1 thread
(`scripts/calibration-results.json`, `tiers`) :

| Palier | Probabilités Meilleur / Bon / Imprécision / Erreur / Gaffe | Parties | Précision (écart à la cible, tolérance) | Gaffes / 40 coups (écart) | Imprécisions / 40 coups | Erreurs / 40 coups | Demi-coups par partie | Ordre respecté |
|---|---|---|---|---|---|---|---|---|
| ≈ 400 | 0,67 / 0,03 / 0,035 / 0,035 / 0,23 | 40 | 59,28 (−2,62, ± 3) | 3,08 (−0,22) | 2,04 | 1,02 | 98,9 | — |
| ≈ 600 | 0,63 / 0,04 / 0,08 / 0,07 / 0,18 | 40 | 62,81 (−1,99, ± 3) | 2,75 (−0,25) | 2,52 | 1,48 | 120,2 | oui |
| ≈ 800 | 0,78 / 0,02 / 0,025 / 0,025 / 0,15 | 40 | 66,65 (−0,25, ± 3) | 2,47 (−0,33) | 1,71 | 0,91 | 64,6 | oui |
| ≈ 1000 | 0,68 / 0,05 / 0,08 / 0,07 / 0,12 | 40 | 68,09 (−2,51, ± 3) | 2,26 (−0,04) | 2,38 | 1,38 | 104,4 | oui |
| ≈ 1200 | 0,81 / 0,01 / 0,025 / 0,025 / 0,13 | 40 | 71,42 (−1,78, ± 3) | 2,07 (−0,03) | 1,6 | 0,92 | 70,9 | oui |
| ≈ 1400 | 0,45 / 0,04 / 0,07 / 0,07 / 0,37 | 40 | 75,79 (+0,29, ± 1,5) | 1,7 (−0,1) | 3,87 | 1,86 | 100 | oui |
| ≈ 1600 | 0,535 / 0,035 / 0,06 / 0,06 / 0,31 | 40 | 78,48 (+0,98, ± 1,5) | 1,52 (−0,08) | 3,74 | 2,01 | 87,3 | oui |
| ≈ 1800 | 0,59 / 0,03 / 0,055 / 0,055 / 0,27 | 40 | 79,35 (−0,35, ± 1,5) | 1,32 (−0,08) | 2,97 | 1,6 | 89 | oui |
| ≈ 2000 | 0,72 / 0,01 / 0,04 / 0,04 / 0,19 | 40 | 83 (+1,3, ± 1,5) | 1,18 (−0,02) | 2,53 | 1,17 | 87,8 | oui |
| ≈ 2200 | 0,82 / 0,01 / 0,025 / 0,025 / 0,12 | 40 | 84,62 (+0,52, ± 1,5) | 0,85 (−0,15) | 1,63 | 0,84 | 94 | oui |

Lecture :
- tous les paliers sont dans leur tolérance, et l'ordre est respecté de ≈ 400 à
  ≈ 2200 : précision 59,28 → 84,62 %, gaffes 3,08 → 0,85 pour 40 coups ;
- le bot fait moins d'imprécisions et d'erreurs que les humains (H24), sauf à
  ≈ 1400 et ≈ 1600, où il en fait autant ;
- aux paliers ≈ 1400 à ≈ 2200 (8 candidats), la probabilité de Gaffe est haute
  car une gaffe tirée retombe souvent, faute de candidat dans la bande, sur le
  pire des 8 coups, qui perd moins de 20 points (H11) ;
- le bruit est grand : d'une série de 40 parties à l'autre, la précision varie de
  plusieurs points pour les mêmes probabilités (H22, H29). Les mesures non
  retenues restent dans `probes`.

## 2. Déroulement

- Choix avant la partie : niveau, couleur (Blancs / Noirs / Aléatoire), cadence.
- **Cadences** : Sans pendule, 3+2, 5+0, 10+0, 15+10, 30+0.
- Le bot joue avec un léger délai simulé (300 à 800 ms), pour ne pas répondre
  instantanément.
- **Annuler le coup** : annule ton dernier coup et la réponse du bot. Possible sans
  limite. Compté et affiché dans le rapport final. Pendant la réflexion du bot, il
  n'annule que ton coup et interrompt sa recherche (décision B22).
- **Barre d'évaluation** masquable (bouton œil), masquée par défaut pendant la
  partie. Elle est calculée par une 2ᵉ instance de Stockfish à pleine force.
- Fin de partie (mat, pat, abandon, temps, nulle par répétition / 50 coups /
  matériel insuffisant) : modale de résultat avec le bouton « Voir le rapport
  d'analyse », qui lance directement l'analyse.

## 3. Indices en deux temps

- L'indice est calculé par l'instance à pleine force (profondeur 16), en avance dès
  que c'est ton tour.
- **1er clic** sur « Indice » : surbrillance de la case de la pièce à jouer.
- **2e clic** : flèche de la case de départ vers la case d'arrivée.
- Un nouveau coup réinitialise l'indice.
- Nombre d'indices visible pendant la partie sur le bouton, « Indice (N) »
  (décision B12), et repris dans le rapport.

## Décisions (validées le 2026-10-24)

- §1 à §3 validés tels quels.
- **B1.** Les 9 paliers ci-dessus, sans curseur continu.
- **B2.** Bouton œil pour afficher ou masquer la barre à tout moment pendant la
  partie ; elle est **masquée au départ** de chaque partie.
- **B3.** Pas de badge « assistée » ; les compteurs d'indices et d'annulations
  figurent seulement dans le rapport (le bouton « Indice (N) » affiche toutefois le
  nombre d'indices, décision B12).
- **B4.** Bouton **Abandonner** (avec confirmation) ; pas de nulle par accord.
- **B5.** Pas de personnage : palier + Elo approximatif uniquement.

## Décisions (2026-10-24) : partie contre le bot (piste C)

Recommandations appliquées par défaut, l'utilisateur étant absent : **à relire**.

- **B6.** Paliers Intermédiaire à Maître (`UCI_LimitStrength`, `UCI_Elo`) :
  `go movetime 1000`. Le niveau bridé choisit son coup à une profondeur fixe liée
  à l'Elo : plus de temps ne change rien.
- **B7.** Délai simulé : le coup du bot s'affiche à
  `max(tirage uniforme 300–800 ms, durée de la recherche)`, compté depuis le
  début de son tour. Sa pendule tourne pendant tout ce temps.
- **B8.** Instance à pleine force : elle analyse chaque position à la
  profondeur 16, y compris pendant la réflexion du bot. La barre suit la
  recherche à chaque profondeur ; l'indice est le premier coup de la recherche
  terminée sur une position où c'est ton tour. Les deux instances gardent
  `Threads = cœurs − 1`.
- **B9.** Erreur du moteur (chargement ou plantage) : la partie est interrompue
  et n'est pas enregistrée. Message « Le moteur a rencontré une erreur. La partie
  est interrompue. » et bouton « Nouvelle partie ».
- **B10.** Pendules : celle des Blancs part au clic sur « Jouer ».
- **B11.** « Annuler le coup » remet les pendules à leur valeur d'avant ton coup
  annulé (temps consommé et incréments compris).
- **B12.** Indices : un indice compte au 1er clic ; la flèche du 2e clic ne
  recompte pas. Le bouton affiche le nombre d'indices demandés
  (« Indice (0) » au départ).
- **B13.** Clic sur « Indice » avant la fin du calcul : il est pris en compte, la
  surbrillance apparaît dès la fin du calcul.
- **B14.** 2e clic : flèche seule (la surbrillance disparaît). Le bouton est
  ensuite désactivé jusqu'au coup suivant.
- **B15.** Pas de compteur sur « Annuler le coup » : il ne figure que dans le
  rapport (B3).
- **B16.** Pas d'annulation après la fin de la partie.
- **B17.** Nulle au temps (l'adversaire ne peut pas mater) : cause « au temps ».
- **B18.** Une partie terminée sans aucun coup (abandon ou temps avant le
  1er coup) n'est pas enregistrée : la modale n'offre que « Nouvelle partie ».
- **B19.** Enregistrement : en-tête `Date` = date locale du début de la partie,
  `playedAt` = début de la partie. Pas de `WhiteElo` / `BlackElo` (la liste
  affiche « Stockfish (Club ≈ 1600) » sans Elo), ni `Site`, `Round` ou
  `Termination`. Pseudo : Lichess, sinon Chess.com, sinon « Moi ».
- **B20.** Cadence enregistrée : `TimeControl` « - » sans pendule (norme PGN),
  avec une cadence « — » dans la liste ; sinon `180+2`, `300+0`, etc., et la
  cadence calculée comme à l'import (3+2 et 5+0 Blitz, 10+0 et 15+10 Rapide,
  30+0 Classique).
- **B21.** L'enregistrement des pseudos (Réglages) ne recalcule pas la couleur
  des parties contre le bot : elle est connue dès la partie.

## Décisions (2026-10-24) : revue finale (phase 4)

Option recommandée, appliquée en l'absence de l'utilisateur, à relire.

- **B22.** « Annuler le coup » reste possible pendant la réflexion du bot : il
  n'annule alors que ton coup et interrompt la recherche du bot.

## Décisions (validées le 2026-10-25) : bot aux erreurs humaines

Les paliers ≈ 400 à ≈ 2200 remplacent les 9 paliers de B1 ; B6 ne concerne plus
que l'ancien bridage et n'a plus d'objet.

- **H1.** Couche d'erreurs humaines (§1, Méthode).
- **H2.** Échelle Lichess pour les Elo affichés.
- **H3.** Paliers ≈ 400 à ≈ 2200 par pas de 200, plus Maximum (Stockfish pleine
  force, `go movetime 2000`).
- **H4.** Calibration par cibles et script de mesure.
- **H5.** Cibles cherchées par l'agent et validées par l'utilisateur (§1).
- **H6.** Palier par défaut à la première visite : ≈ 1000. Un choix mémorisé avec
  un ancien identifiant de palier n'est pas reconnu : on revient à ≈ 1000.
- **H7.** Cibles mesurées sur les parties Rapide et Classique de Lichess.
- **H8.** ≈ 400 : prolongement linéaire de la pente de ≈ 600 à ≈ 1000
  (61,9 % de précision, 3,3 gaffes pour 40 coups).
- **H9.** Seuls ± 3 points de précision et ± 0,5 gaffe pour 40 coups sont
  bloquants ; imprécisions et erreurs sont de simples repères.
- **H10.** Calibration sur **N = 40 parties** par palier, jouées sur 4 moteurs en
  parallèle, chaque invocation restant sous 20 min. Avec N = 10, l'erreur-type de
  la précision moyenne (2,2 à 3,9 points chez les humains) valait la tolérance.
- **H11.** Bande vide : le candidat dont la perte est la plus élevée parmi les
  bandes moins graves, sinon la plus faible parmi les plus graves ; tirage
  uniforme entre pertes égales.
- **H12.** Si la catégorie tirée est « Meilleur / Très bon » et qu'un mat est
  disponible parmi les candidats, le bot joue le mat le plus court (le win%
  plafonne : sans cela, un bot gagnant pourrait ne jamais mater).
- **H13.** Identifiants des paliers : `elo400` … `elo2200` et `maximum`.
- **H14.** Le script d'extraction des cibles est gardé dans
  `scripts/lichess-targets.ts`.
- **H15.** La calibration utilise **8 moteurs × 1 thread** (mesures exploratoires
  et mesure finale à N = 40) : à profondeur fixe, un thread suffit, et 8 moteurs
  vont 3,4 fois plus vite que 4 × 2 (environ 6 min pour 40 parties au lieu de 19).
  Remplace les « 4 moteurs » de H10.
- **H16.** Si la catégorie tirée est « Meilleur / Très bon » et que le win% du
  meilleur coup est ≥ 95, le bot joue le meilleur coup : dans une position
  décidée, presque tous les coups perdent ≤ 2 points et le tirage uniforme
  faisait tourner le bot en rond (parties de 124 à 146 demi-coups, un tiers de
  nulles au palier ≈ 1000). Le mat le plus court (H12) reste prioritaire.

## Décisions (2026-10-25) : calibration du bot, prises en cours de ticket

Options recommandées ou les plus simples, appliquées sans attendre : **à relire**.

- **H17.** `tsx` installe esbuild : son script d'installation n'est pas autorisé
  (`esbuild: false` dans `pnpm-workspace.yaml`) ; tsx fonctionne sans lui.
- **H18.** Les scripts TypeScript de `scripts/` sont vérifiés par `pnpm typecheck`
  (`tsconfig.scripts.json`, mêmes règles strictes que l'application).
- **H19.** `scripts/calibration-results.json` garde toutes les mesures
  (`probes`) et, par palier, la mesure de 40 parties qui atteint les cibles
  (`tiers`) ; les probabilités retenues sont celles de cette mesure.
- **H20.** Une partie de calibration s'arrête à 400 demi-coups et est analysée
  telle quelle (garde-fou ; aucune ne l'atteint depuis H16).
- **H21.** Avant H15, des sondes de 4 à 16 parties ont servi à explorer ; elles
  ne comptent pas comme calibration.
- **H22.** Le bruit de mesure est grand : entre deux séries de 40 parties, la
  précision varie de 4 à 6 points pour des probabilités voisines. Un palier est
  calibré dès qu'une mesure de 40 parties est dans la tolérance (définition du
  ticket), sans exiger une 2ᵉ mesure.
- **H23.** Chez le bot, le taux de gaffes fixe presque seul la précision : 3,3
  gaffes pour 40 coups donnent environ 56 %. Au palier ≈ 400, la calibration vise
  donc le bas de la tolérance des gaffes pour tenir celle de la précision.
- **H24.** Pour tenir la précision visée, le bot fait moins d'imprécisions et
  d'erreurs que les humains (environ deux fois moins) : quand il tire
  « Meilleur / Très bon », il joue au hasard un coup qui perd jusqu'à 2 points,
  là où un humain joue plus souvent le meilleur. Ces compteurs ne sont que des
  repères (H9).
- **H25.** Paliers ≈ 1400 à ≈ 2200 : 40 parties prennent plus de 13 min
  (recherche à profondeur 12). Une mesure est donc faite en **5 parts de
  8 parties** (une partie par moteur), mêmes probabilités et autres graines ;
  `--record` additionne les parts et retient la somme quand elle atteint
  40 parties.

## Décisions (validées le 2026-10-25) : paliers strictement ordonnés

- **H26.** Les paliers sont **strictement ordonnés** : de ≈ 400 à ≈ 2200, la
  précision mesurée croît strictement d'un palier au suivant, et les gaffes pour
  40 coups décroissent ou restent égales. Aux paliers ≈ 1400 à ≈ 2200, la
  tolérance est resserrée à **± 1,5 point de précision** (± 0,5 gaffe inchangé) ;
  les paliers ≈ 400 à ≈ 1200 gardent ± 3 points. Toujours N = 40 parties sur
  8 moteurs × 1 thread ; aucune part n'est écartée, seule la somme compte. Si un
  palier n'atteint pas ± 1,5 à cause du bruit, N passe à 80 plutôt que d'élargir
  la tolérance.

## Décisions (2026-10-25) : ordre des paliers, prises en cours de ticket

Options recommandées ou les plus simples, appliquées sans attendre : **à relire**.

- **H27.** ≈ 800 faisait 2,80 gaffes pour 40 coups contre 2,75 à ≈ 600 : la règle
  H26 n'était pas respectée (de 0,05). ≈ 800 est recalibré, plutôt que ≈ 600, car
  sa fenêtre est plus large (gaffes de 2,26 à 2,75, précision de 63,9 à 68,09).
- **H28.** N = 80 : la mesure de 40 parties est prolongée de 40 parties avec les
  mêmes probabilités (autres graines), et `--record` additionne les parts. Une
  part compte désormais 20 parties au lieu de 8 (H25) : les moteurs attendent
  moins la partie la plus longue de chaque part.
- **H29.** Aux paliers ≈ 1400 à ≈ 2200 (même recherche), l'écart entre deux
  paliers (environ 2 points) est inférieur au bruit d'une mesure de 40 parties.
  Les probabilités sont donc choisies avec une régression linéaire sur toutes les
  mesures en MultiPV 8 : précision ≈ 88,2 − 29,1 × p(Gaffe) − 11,3 × p(Bon +
  Imprécision + Erreur), puis vérifiées par une mesure. ≈ 1800 (79,35 %,
  1,32 gaffe) respecte déjà H26 et est gardé.
