# Analyse de partie — VALIDÉ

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

Le code applique la variante de lila décrite en A5 : constantes exactes, 100 si le
coup ne perd rien, et bonus d'incertitude de + 1.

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
| 0 | **Forcé** | Un seul coup légal. Exclu de la précision et des compteurs de qualité ; compté dans sa propre ligne « Forcé ». |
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

Ces seuils (en points de win%) sont proches de ceux, publics, de Chess.com. Lichess
compte en « chances de gain » de −1 à 1 : ses écarts de 0,1, 0,2 et 0,3 (lila,
`Advice.scala`) valent 5, 10 et 15 points de win%. Ses imprécisions et erreurs
commencent donc aux mêmes seuils que les nôtres, et sa gaffe (15) est plus stricte
que la nôtre (20). Les seuils sont des constantes centralisées et versionnées
(`ALGO_VERSION`).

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
- Chaque ligne est rejouée avec chessops et toutes les positions intermédiaires
  sont indexées. L'index est calculé à l'avance par `scripts/build-openings.mjs`
  (lancé à la main), qui écrit `src/domain/openings.data.json` ; l'application ne
  fait que le charger. Clé : EPD, c'est-à-dire FEN sans compteurs de coups, la case
  en passant n'étant gardée que si une prise en passant est légale. Valeur : le nom
  de l'ouverture le plus spécifique.
- Le nom de l'ouverture s'affiche en tête du rapport, et à chaque coup « Théorie ».

## 8. Paramètres du moteur pour l'analyse

- Profondeur configurable. Défaut proposé : **18**, préréglages 14 / 18 / 22.
- MultiPV 2 sur chaque position, nécessaire pour Excellent et pour afficher une
  alternative. L'analyse reste en MultiPV 2 (décision P2).
- Les positions sont réparties sur 4 moteurs en parallèle (décision P1).
- Positions analysées : les n+1 positions de la partie. L'évaluation de P1 d'un coup
  est l'évaluation de P0 du coup suivant, donc pas de double calcul.
- Les coups de Théorie sont tout de même évalués, pour le graphique.

## Décisions (validées le 2026-10-24)

- §1 à §8 validés tels quels.
- **A1.** Catégorie **« Forcé »** ajoutée, évaluée en tout premier (avant Théorie) :
  un seul coup légal. Icône discrète, coup **exclu** de la précision et des compteurs
  de qualité.
- **A2.** Seuils 2 / 5 / 10 / 20 / >20, non configurables.
- **A3.** Profondeur par défaut 18 (préréglages 14 / 18 / 22).
- **A4.** Précision : algorithme Lichess.
- **A5.** Précision par coup : code de référence de lila
  (`AccuracyPercent.fromWinPercents`). 100 si le coup ne perd rien
  (`winAfter ≥ winBefore`), sinon la formule du §2 avec les constantes exactes de
  lila, **+ 1** (« bonus d'incertitude »), bornée à [0, 100]. Chiffres identiques
  à ceux de Lichess. Les mats restent à 100 / 0 (§1), alors que lila les borne à
  ±1000 cp.
- **A6.** Reprise de même valeur (§4.6, §5.4) : le coup capture, sur la case où
  l'adversaire vient de capturer, une pièce de même valeur que celle qu'il a prise
  (prise en passant comprise).
- **A7.** Sacrifice maintenu (§4.3) : bilan mesuré à la fin des 4 demi-coups de la
  variante principale de P1, ou à la fin de la variante si elle est plus courte
  (mat). Une variante vide ne maintient pas le sacrifice.
- **A8.** Positions intermédiaires de la base d'ouvertures (§7) : nom de la
  position nommée la plus proche avant elle sur la ligne. Si plusieurs lignes y
  passent (transposition), la position nommée la plus profonde l'emporte, puis
  l'ordre des fichiers (`a.tsv` → `e.tsv`).
- **A9.** Noms d'ouvertures en anglais, tels que dans la source, pour l'instant.
  Une éventuelle traduction sera décidée avec le rapport.
- **A10.** §5.3 (`win%(PV2) < 90`) conservé comme garde-fou, bien qu'il soit
  impliqué par §5.2 : un écart ≥ 20 donne déjà `win%(PV2) ≤ 80`.
- **A11.** §6.1 lu à la lettre : seul un coup adverse classé Erreur ou Gaffe
  déclenche l'Occasion manquée ; une Occasion manquée adverse ne compte pas.

## Décisions (validées le 2026-10-24) : pipeline d'analyse (ticket 2.2)

- **B1.** Cache des évaluations : si une position est en cache à plusieurs
  profondeurs au moins égales à celle demandée, la plus profonde est utilisée.
- **B2.** Les positions de mat et de pat ne sont pas envoyées au moteur : la
  classification les résout par les règles.
- **B3.** Une recherche interrompue par « Annuler » n'est pas mise en cache.
- **B4.** Clé du cache des évaluations : FEN sans le numéro de coup complet
  (6ᵉ champ), compteur des 50 coups conservé.
- **B5.** Une analyse faite à une autre profondeur n'est pas affichée : la partie
  est réanalysée à la profondeur des réglages, en réutilisant les évaluations au
  moins aussi profondes.

## Décisions (validées le 2026-10-25) : vitesse de l'analyse

Mesures de l'utilisateur sur M4, binaire `stockfish-19.js` dans Node : à profondeur
fixe, plus de threads n'accélère presque rien ; MultiPV 2 double le coût d'une
recherche ; paralléliser entre positions est le vrai levier.

Résultat mesuré dans Chrome headless sur M4 (partie de 50 coups, 101 positions,
profondeur 18) : plus de 740 s avec un moteur à 9 threads, 45 s avec le pool.

- **P1.** Pool de **4 moteurs** en parallèle, `Threads = 2` et `Hash = 128` chacun
  (voir `ARCHITECTURE.md`, « Pool de moteurs de l'analyse »).
- **P2.** Abandonnée : l'analyse reste en **MultiPV 2** sur chaque position. Il
  était prévu de chercher en MultiPV 1, puis le 2ᵉ meilleur coup par une 2ᵉ
  recherche limitée aux autres coups (`searchmoves`), seulement quand le coup joué
  est le meilleur. Mesuré avec le pool (Node, 4 moteurs × 2 threads, profondeur 18,
  partie de 50 coups, 3 paires de runs alternées) : temps de MultiPV 1 + 2ᵉ coup
  rapporté à MultiPV 2 de 1,17, 0,88 et 0,96, soit **aucun gain**. La 2ᵉ recherche
  coûte autant qu'une première, et **51 % des coups** la demandent (247 sur 481, sur
  5 parties). De plus, la classification n'aurait pas été strictement identique :
  `loss` vient de l'évaluation de la position après le coup, une autre recherche que
  la 2ᵉ ligne ; un coup différent du meilleur, avec `loss ≤ 0.5`, pouvait donc en
  théorie rester Excellent avec MultiPV 2 et ne plus l'être (jamais observé sur ces
  481 coups). Le support de `searchmoves` a été retiré du client UCI.
- **P3.** Profondeur par défaut inchangée (18).
- **P4.** Pas d'analyse progressive pour l'instant.
