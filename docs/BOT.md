# Jouer contre le bot — VALIDÉ

## 1. Niveaux

Stockfish n'accepte pas `UCI_Elo` en dessous d'environ 1320. En dessous, on utilise
`Skill Level` avec un temps de réflexion court.

| Palier | Elo visé (approx.) | Réglage UCI |
|---|---|---|
| Débutant | ≈ 400 | Skill Level 0, `go depth 1` |
| Novice | ≈ 700 | Skill Level 2, `go depth 3` |
| Amateur | ≈ 1000 | Skill Level 5, `go movetime 200` |
| Intermédiaire | ≈ 1350 | UCI_LimitStrength, UCI_Elo 1350 |
| Club | ≈ 1600 | UCI_Elo 1600 |
| Confirmé | ≈ 1900 | UCI_Elo 1900 |
| Expert | ≈ 2200 | UCI_Elo 2200 |
| Maître | ≈ 2500 | UCI_Elo 2500 |
| Maximum | ≈ 3500 | Pleine force, `go movetime 2000` |

Les Elo affichés sont indicatifs (échelle CCRL et non Elo humain en ligne). On les
affiche sous la forme « ≈ 1600 ».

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
