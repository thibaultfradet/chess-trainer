# Jouer contre le bot — PROPOSITION (en attente de validation)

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
  limite. Compté et affiché dans le rapport final.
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
- Compteur « Indices : N » visible pendant la partie et repris dans le rapport.

## Questions ouvertes

- **B1.** Paliers : ces 9 niveaux, ou un curseur Elo continu de 400 à 3000 par pas
  de 100 ? *Recommandation : les paliers, plus lisibles.*
- **B2.** Barre d'évaluation masquée **par défaut** pendant la partie ?
  *Recommandation : oui.*
- **B3.** Un indice ou une annulation doit-il marquer la partie comme « assistée »
  dans la liste des parties ? *Recommandation : oui, petit badge.*
- **B4.** Le bot propose-t-il ou accepte-t-il la nulle ? Abandon possible pour toi ?
  *Recommandation : bouton Abandonner seulement, pas de nulle par accord.*
- **B5.** Faut-il des noms ou personnages de bot ? (Pas ceux de Chess.com.)
  *Recommandation : non, juste le palier et l'Elo.*
