# Analyse de partie — PROPOSITION (en attente de validation)

## 1. Probabilité de gain (win%)

Formule de Lichess, à partir de l'évaluation `cp` du point de vue du joueur concerné :

```
win%(cp) = 50 + 50 × (2 / (1 + exp(-0.00368208 × cp)) − 1)
```

- `cp` est borné à [−1000, 1000] avant le calcul (comme Lichess).
- **Mat** : un mat pour le joueur donne win% = 100, un mat contre lui donne win% = 0.
- Pour un coup joué par X, en notant P0 la position avant le coup et P1 la position après :
  - `winBefore` = win% de X dans P0, d'après le meilleur coup du moteur (MultiPV 1) ;
  - `winAfter` = win% de X dans P1 (évaluation de P1, convertie au point de vue de X) ;
  - `loss = max(0, winBefore − winAfter)`.

## 2. Précision (accuracy)

Formule de Lichess, par coup :

```
accuracy(coup) = clamp(103.1668 × exp(−0.04354 × loss) − 3.1669, 0, 100)
```

Précision d'une partie par joueur : moyenne de deux valeurs.
1. Une **moyenne pondérée par la volatilité** : écart-type du win% sur une fenêtre
   glissante, de taille comprise entre 2 et 8 selon la longueur de la partie, bornée
   à [0.5, 12].
2. La **moyenne harmonique** des précisions par coup.

C'est l'algorithme Lichess tel que publié, donc des chiffres comparables à ceux que
tu connais déjà.

## 3. Classification

Ordre d'évaluation : la première règle qui s'applique gagne.

| # | Catégorie | Règle |
|---|---|---|
| 1 | **Théorie** | La position après le coup existe dans la base d'ouvertures, et tous les coups précédents de la partie étaient eux aussi « Théorie ». |
| 2 | **Brillant** | Voir §4. |
| 3 | **Excellent** (seul bon coup) | Voir §5. |
| 4 | **Meilleur coup** | Coup = MultiPV 1 du moteur, ou `loss ≤ 0.5`. |
| 5 | **Occasion manquée** | Voir §6 (remplace Erreur ou Gaffe). |
| 6 | **Très bon** | `loss ≤ 2` |
| 7 | **Bon** | `2 < loss ≤ 5` |
| 8 | **Imprécision** | `5 < loss ≤ 10` |
| 9 | **Erreur** | `10 < loss ≤ 20` |
| 10 | **Gaffe** | `loss > 20` |

Ces seuils (en points de win%) sont proches de ceux, publics, de Chess.com. Ceux de
Lichess sont plus tolérants (imprécision à 10, erreur à 20, gaffe à 30). Les seuils
sont des constantes centralisées et versionnées (`ALGO_VERSION`).

## 4. Brillant : définition algorithmique

Un coup est Brillant si **toutes** les conditions suivantes sont réunies :
1. **Bon coup** : `loss ≤ 2` (Meilleur ou Très bon).
2. **Sacrifice réel** : l'une des deux conditions suivantes.
   - La pièce jouée arrive sur une case où l'échange statique est perdant pour elle
     (SEE ≤ −2, en unités pion=1, cavalier/fou=3, tour=5, dame=9).
   - Ou le coup laisse en prise une autre pièce du joueur (SEE ≤ −2 sur sa case),
     alors qu'elle n'y était pas avant le coup.
3. **Sacrifice maintenu** : le long de la variante principale après le coup (4
   demi-coups), le bilan matériel du joueur reste inférieur d'au moins 2 points à
   celui d'avant le coup. On exclut ainsi les « faux sacrifices » regagnés
   immédiatement.
4. **Position saine** : `winAfter ≥ 50`. On ne parle pas de sacrifice brillant dans
   une position perdante.
5. **Pas déjà écrasant** : `winBefore < 95`. Sacrifier quand tout gagne n'a rien de
   brillant.
6. Le coup n'est **pas la seule option légale**, et le joueur n'est pas en train de
   reprendre une pièce de même valeur.

## 5. Excellent (seul bon coup) : définition algorithmique

Analyse en MultiPV 2 sur P0. Le coup est Excellent si :
1. Coup joué = MultiPV 1, ou `loss ≤ 0.5`.
2. **Écart avec le 2ᵉ meilleur coup** : `win%(PV1) − win%(PV2) ≥ 20`. Autrement dit,
   tout autre coup aurait été au moins une Erreur.
3. **Enjeu réel** : `win%(PV2) < 90`. Si même le 2ᵉ coup gagne largement, on ne
   distingue rien.
4. Plus d'un coup légal, et pas une simple reprise de pièce de même valeur.

## 6. Occasion manquée : définition algorithmique

Un coup qui serait une Erreur ou une Gaffe devient « Occasion manquée » si :
1. Le coup précédent de l'adversaire est classé Erreur ou Gaffe (il t'avait offert
   quelque chose).
2. `winBefore ≥ 60` : tu avais un vrai avantage à saisir.
3. `winAfter ≥ winAvantErreurAdverse − 5` : tu reviens à peu près au niveau d'avant
   l'erreur adverse, sans t'enfoncer au-delà. Si tu te mets en danger au-delà, cela
   reste une Erreur ou une Gaffe.

## 7. Théorie

- Source : `lichess-org/chess-openings` (CC0), fichiers `a.tsv` à `e.tsv`, colonnes
  `eco`, `name`, `pgn`.
- Au chargement, chaque ligne est rejouée avec chessops et toutes les positions
  intermédiaires sont indexées. Clé : EPD, c'est-à-dire FEN sans compteurs de coups.
  Valeur : le nom de l'ouverture le plus spécifique.
- Le nom de l'ouverture s'affiche en tête du rapport, et à chaque coup « Théorie ».

## 8. Paramètres du moteur pour l'analyse

- Profondeur configurable. Défaut proposé : **18**, préréglages 14 / 18 / 22.
- MultiPV 2 sur chaque position, nécessaire pour Excellent et pour afficher une
  alternative.
- Positions analysées : les n+1 positions de la partie. L'évaluation de P1 d'un coup
  est l'évaluation de P0 du coup suivant, donc pas de double calcul.
- Les coups de Théorie sont tout de même évalués, pour le graphique.

## Questions ouvertes

- **A1.** Ajouter une catégorie **« Forcé »** pour un coup unique légal, comme
  Chess.com ? *Recommandation : oui, icône discrète, exclue de la précision.*
- **A2.** Seuils : version Chess.com (2/5/10/20, ci-dessus) ou Lichess (−/−/10/20/30) ?
  *Recommandation : ci-dessus.*
- **A3.** Profondeur par défaut 18 ? Avec la NNUE complète sur M4, compter environ
  1 à 2 s par position, soit 1 à 3 minutes pour une partie de 40 coups.
- **A4.** Précision : algorithme Lichess (ci-dessus), ou moyenne simple (plus lisible
  mais moins juste) ? *Recommandation : Lichess.*
