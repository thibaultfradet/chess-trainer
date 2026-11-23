# Interface — VALIDÉ (spec écrite, sans maquette, à la demande de l'utilisateur)

Ambiance et ergonomie inspirées de Chess.com, sans aucun élément protégé : pas de
logo, de nom, de jeu de pièces ni de personnage de Chess.com.
Cible : écran de bureau, largeur minimale **1024 px** (pas de version mobile).

## 1. Thème (tokens de `src/styles/variables.css`)

| Token | Valeur | Usage |
|---|---|---|
| `--bg` | `#262421` | fond de page |
| `--bg-panel` | `#21201d` | panneaux, barre latérale |
| `--bg-elevated` | `#302e2b` | cartes, survol, modales |
| `--border` | `#3c3a37` | séparateurs |
| `--text` | `#e8e6e3` | texte principal |
| `--text-muted` | `#9e9b98` | texte secondaire |
| `--accent` | `#81b64c` | boutons principaux (vert) |
| `--accent-hover` | `#a3d160` | survol des boutons principaux |
| `--board-light` | `#ebecd0` | cases claires |
| `--board-dark` | `#739552` | cases foncées |
| `--highlight-last` | `rgba(255, 255, 51, 0.45)` | dernier coup joué |
| `--highlight-hint` | `rgba(255, 170, 0, 0.55)` | pièce suggérée par l'indice |
| `--arrow-best` | `#81b64c` (opacité 0.8) | flèche du meilleur coup |
| `--arrow-hint` | `#ffaa00` (opacité 0.8) | flèche d'indice |
| `--arrow-opacity` | `0.8` | opacité des flèches |
| `--draw-arrow-orange` / `-green` / `-red` / `-blue` | `rgba(255, 170, 0, 0.8)` / `rgba(159, 207, 63, 0.8)` / `rgba(248, 85, 63, 0.8)` / `rgba(72, 193, 249, 0.8)` | flèches au clic droit : sans touche / Maj / Ctrl / Alt (E2) |
| `--draw-opacity` | `0.8` | opacité des flèches au clic droit, en plus de celle de leur couleur |
| `--draw-square-red` / `-green` / `-orange` / `-blue` | `rgba(235, 97, 80, 0.8)` / `rgba(172, 206, 89, 0.8)` / `rgba(255, 170, 0, 0.8)` / `rgba(82, 176, 220, 0.8)` | cases au clic droit : sans touche / Maj / Ctrl / Alt (E2) |
| `--eval-white` | `#ffffff` / `--eval-black` `#403d39` | barre d'évaluation |
| `--result-loss` | `#fa412d` | pastille de défaite (victoire : `--accent`, nulle : `--text-muted`) |
| `--radius` | `6px` | arrondis |

Police : pile système (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
sans-serif`), sans police externe. Chiffres tabulaires pour la précision et les
pendules.

## 2. Couleurs et icônes de classification

Icônes **dessinées par nous** en SVG (`src/icons/`) : un disque coloré de 18 px avec
un glyphe blanc. Elles s'affichent dans la liste des coups, dans la carte du coup et
en badge sur le coin haut-droit de la case d'arrivée, sur l'échiquier. Le badge suit
la taille de l'échiquier : 40 % de la case, au lieu de 18 px.

| Catégorie | Couleur | Glyphe |
|---|---|---|
| Brillant | `#1baca6` | `!!` |
| Excellent | `#5b8bb0` | `!` |
| Meilleur coup | `#81b64c` | étoile |
| Très bon | `#96bc4b` | pouce levé |
| Bon | `#95b776` | coche |
| Théorie | `#a88865` | livre ouvert |
| Forcé | `#97a0a8` | flèche droite |
| Imprécision | `#f7c045` | `?!` |
| Erreur | `#ffa459` | `?` |
| Gaffe | `#fa412d` | `??` |
| Occasion manquée | `#ff7769` | croix |

## 3. Disposition générale

```
┌────────┬───────────────────────────────────────────────┬──────────────────────┐
│ Barre  │  Bandeau joueur du haut (nom, Elo, pendule)   │  Panneau droit       │
│ latér. │ ┌──┐┌──────────────────────────────────────┐  │  (400 px, onglets)   │
│ 180 px │ │Év││                                      │  │                      │
│        │ │al││          ÉCHIQUIER (carré)           │  │                      │
│ Parties│ │  ││   taille = min(hauteur dispo,        │  │                      │
│ Analyse│ │24││        largeur dispo)                │  │                      │
│ Jouer  │ │px││                                      │  │                      │
│ Problèm│ │  ││                                      │  │                      │
│ Réglag.│ └──┘└──────────────────────────────────────┘  │                      │
│        │  Bandeau joueur du bas                        │                      │
│ ●Ollama│                                               │                      │
└────────┴───────────────────────────────────────────────┴──────────────────────┘
```

- **Barre latérale** : nom de l'app « Chess Trainer » en texte simple (pas de logo),
  puis les liens Parties / Analyse / Jouer / Problèmes / Réglages avec icône et
  libellé. En bas,
  l'état d'Ollama : point vert « Coach disponible » ou point gris « Coach hors
  ligne ».
- **Échiquier** : pièces **cburnett** (assets fournis par chessground), coordonnées
  à l'intérieur des cases, animations chessground de 200 ms. Bouton « Retourner
  l'échiquier » (icône ⟲) dans le panneau droit. Clic droit comme sur chess.com :
  flèches (coudées pour un saut de cavalier) et cases colorées, sur toutes les
  pages (décisions E1 à E7).
- **Barre d'évaluation** à gauche de l'échiquier, de même hauteur. Le côté du joueur
  du bas est en bas. Valeur affichée en petit à l'extrémité du camp avantagé
  (`+1.3`, `M4`). Transition de hauteur de 300 ms.
- **Bandeaux joueurs** : pseudo, Elo entre parenthèses, et la pendule à droite en
  mode Jouer.

## 4. Page Analyse (`/analyse/:gameId`)

Panneau droit, deux onglets : **Rapport** et **Coups**.

- **Rapport** :
  - nom de l'ouverture ;
  - deux grandes tuiles de précision (Blancs / Noirs, par exemple « 87,4 ») ;
  - tableau des compteurs : une ligne par catégorie (icône, libellé, nombre pour les
    Blancs, nombre pour les Noirs), dans l'ordre du §2 ;
  - **graphique d'évaluation** : aire blanche au-dessus et sombre en dessous, sur le
    win% des Blancs. Points colorés sur les coups Brillant, Excellent, Erreur, Gaffe
    et Occasion manquée. Un clic amène au coup ; un trait vertical marque le coup
    courant.
  - bouton principal « Revoir les coups », qui ouvre l'onglet Coups.
- **Coups** :
  - **carte du coup courant** en haut : icône et phrase (« Cf3 est une gaffe »),
    texte du coach, meilleur coup et variante principale en SAN. Un clic sur un coup
    de la variante prévisualise la position ; le bouton « Retour à la partie »
    revient au coup courant. Boutons « Réessayer » et « Voir le meilleur coup »,
    seulement à partir de l'Imprécision ;
  - liste des coups sur deux colonnes (numéro, coup blanc, coup noir), avec l'icône
    de chaque coup et le coup courant surligné ;
  - barre de navigation en bas : ⏮ ◀ ▶ ⏭. Clavier : ← → (coup par coup) et
    Début / Fin.
- **Sur l'échiquier** : surbrillance du dernier coup, badge de classification sur la
  case d'arrivée, flèche verte du meilleur coup quand le coup joué n'était pas le
  meilleur.
- **Mode Réessayer** : l'échiquier revient à la position avant le coup, le joueur au
  trait joue. Le coup est accepté si `loss ≤ 2` ; la carte affiche alors « Bien
  joué ! » ; sinon « Ce n'est pas le meilleur coup, réessaie » et le coup est annulé
  après 600 ms. Boutons « Voir la solution » et « Quitter ».
- **Analyse en cours** : barre de progression dans le panneau
  (« Analyse en cours… 23 / 81 positions ») et bouton « Annuler ».

## 5. Page Parties (`/parties`)

- En-tête : bouton principal « Importer », qui ouvre une modale à trois onglets :
  Coller un PGN / Fichier PGN / Chess.com / Lichess (import par pseudo).
- Barre de filtres : plateforme, cadence (bullet, blitz, rapide, classique,
  correspondance), résultat (victoires, nulles, défaites), période (du… au…).
- Liste : date, plateforme, cadence, adversaire et son Elo, résultat (pastille verte,
  grise ou rouge), précision si l'analyse est faite, bouton « Analyser » ou
  « Voir le rapport ».

## 6. Page Jouer (`/jouer`)

- **Avant la partie** (panneau droit) : liste des 9 paliers (nom et « ≈ Elo »),
  couleur (Blancs / Aléatoire / Noirs), cadence, bouton principal « Jouer ».
- **Pendant la partie** : liste des coups ; boutons « Indice (N) », « Annuler le
  coup », « Abandonner », œil (barre d'évaluation, masquée au départ), « Retourner
  l'échiquier ». Pendules dans les bandeaux joueurs ; celle du joueur au trait est
  en surbrillance, et elle passe au rouge sous 10 s.
- **Fin de partie** : modale avec le résultat et sa cause, et les boutons « Voir le
  rapport d'analyse » (principal) et « Nouvelle partie ».

## 6 bis. Page Problèmes (`/problemes`)

Spécifiée dans `docs/PUZZLES.md` §4 : plateau sans bandeaux joueurs, panneau à deux
onglets (Problème, Historique).

## 7. Page Réglages (`/reglages`)

Mes pseudos (Chess.com, Lichess), profondeur d'analyse (14 / 18 / 22), modèle Ollama
(liste issue de `/api/tags`, avec l'état de la connexion), sons activés oui/non.

## 8. Sons

Sons courts **CC0** dans `public/sounds/` (sources, auteur et licence de chaque
fichier dans `public/sounds/LICENSE.md`) : coup, capture, échec, roque, promotion,
début de partie, fin de partie, coup refusé. Ils sont coupés par le réglage
« Sons activés » (F2). Si un coup en combine plusieurs : échec > promotion > roque >
capture > coup. Déclenchement :

- **Jouer** : début de partie, chaque coup (le tien et celui du bot), fin de partie.
- **Analyse** : un son par pas (◀ ▶, ← →) ; aucun son lors d'un saut (Début, Fin,
  clic dans la liste des coups ou dans le graphique).
- **Réessayer** : coup accepté, son du coup ; coup refusé, son « coup refusé ».

Choix initial fait en l'absence de l'utilisateur (décisions S1 à S7) : les sons
peuvent être remplacés en gardant les mêmes noms de fichiers.

## Décisions (validées le 2026-10-24) : import PGN et page Parties

- **D1.** Date d'une partie : `UTCDate` + `UTCTime` si `UTCDate` est complet, sinon
  `Date` (minuit UTC) ; date partielle ou absente : inconnue (« — », en fin de liste).
- **D2.** Rejetées en erreur : partie sans coup, variantes non standard, y compris
  le Chess960 (« variante non prise en charge (Chess960) »).
- **D3.** Résultat `*` importé ; `TimeControl` absent ou illisible : cadence « — ».
- **D4.** PGN stocké : texte brut de la partie (commentaires et pendules conservés).
- **D5.** L'enregistrement des pseudos recalcule la couleur des parties existantes.
- **U1.** Aucun pseudo reconnu : colonne Adversaire « Blancs (Elo) – Noirs (Elo) »,
  pastille neutre affichant le score (`1-0`, `0-1`, `½-½`).
- **U2.** Pastille : point coloré avec infobulle (Victoire / Nulle / Défaite) ; pas
  de pastille pour un résultat `*`.
- **U3.** Tableau Date / Plateforme / Cadence / Adversaire / Résultat (colonne
  Précision ajoutée par U9) ; date
  `15/03/2024` ; « Analyser » en bouton secondaire ; pas de suppression.
  Liste vide : « Aucune partie importée. Cliquez sur « Importer » pour commencer. »
- **U4.** Modale `<dialog>` native « Importer des parties », bouton « Fermer » ;
  composants communs `Modal`, `Tabs`, `Button`.
- **U5.** Onglet Fichier : `.pgn`, plusieurs fichiers, import au clic sur
  « Importer », pas de glisser-déposer.
- **U6.** Résumé dans la modale (qui reste ouverte), zéros omis sauf le premier
  (« 0 partie importée, 3 doublons ignorés ») ; détail
  « Partie 2 (Carla – alice) : coup 2… Qh5 illégal ».
- **U7.** Liste rafraîchie par `useLiveQuery` (dexie-react-hooks).
- **U8.** Réglages : section « Mes pseudos », champs « Pseudo Chess.com » et
  « Pseudo Lichess », bouton « Enregistrer », confirmation « Pseudos enregistrés ».

## Décisions (validées le 2026-10-24) : pipeline d'analyse (ticket 2.2)

- **P1.** Page Analyse : l'échiquier affiche la partie réelle (noms, Elo, position
  au coup courant), depuis la position initiale. La barre d'évaluation montre
  l'évaluation en cache de la position courante, et reste masquée tant qu'aucune
  n'est connue.
- **P2.** Après « Annuler » : « Analyse annulée » et bouton principal « Relancer
  l'analyse ».
- **P3.** Erreurs : « Partie introuvable. » avec « Retour aux parties » ;
  « L'analyse a échoué. » avec « Réessayer ».
- **P4.** Résumé temporaire, jusqu'au rapport (ticket 2.3) :
  « Précision : Blancs 87,4 · Noirs 72,1 », puis une ligne par catégorie dans
  l'ordre du §2 (« Gaffe : 1 · 2 »). Les catégories à zéro des deux côtés sont
  masquées, « — » sans précision.
- **P5.** Progression : texte « Analyse en cours… 23 / 81 positions », barre de
  6 px (`--accent` sur `--bg-elevated`, coins arrondis), bouton secondaire
  « Annuler ».
- **P6.** Réglages : section « Analyse » sous « Mes pseudos », libellé
  « Profondeur d'analyse », boutons segmentés « 14 », « 18 », « 22 » (18 par
  défaut), sous-texte « Plus la profondeur est élevée, plus l'analyse est fiable
  et longue. » Enregistrement immédiat au clic, confirmation « Profondeur
  enregistrée ».

## Décisions (validées le 2026-10-24) : page Analyse (ticket 2.3)

- **R1.** Barre latérale : le lien « Analyse » ouvre la dernière partie ouverte sur
  la page Analyse, mémorisée dans les réglages ; sans partie, il mène à `/parties`.
- **R2.** Notation française partout (liste des coups, carte du coup, variante,
  infobulle du graphique) : R, D, T, F, C (« Cf3 »).
- **R3.** Noms d'ouvertures en anglais, tels que dans la source, pour ce ticket
  (décision A9).
- **R4.** Avant la fin de l'analyse (en cours, annulée, en erreur) : panneau du
  ticket 2.2, sans onglets ni navigation. Une fois l'analyse terminée : onglets,
  ouverts sur Rapport.
- **R5.** Ouverture : nom de la position après le dernier coup Théorie, seul, sous
  le petit libellé « Ouverture » ; ligne masquée sans coup de théorie.
- **R6.** Précision : titre « Précision », une tuile par camp avec « Blancs » ou
  « Noirs », le pseudo dessous et le chiffre en 28 px gras. Tuile blanche à texte
  foncé pour les Blancs, tuile sombre (`--eval-black`) à texte clair pour les Noirs.
- **R7.** Compteurs : pas d'en-tête (les tuiles en tiennent lieu) ; nombres dans la
  couleur de la catégorie, 0 en `--text-muted`.
- **R8.** Graphique (précise le §4) : 120 px de haut. L'aire blanche
  (`--eval-white`) monte du bas jusqu'à la courbe, sur fond `--eval-black` : le haut
  signifie que les Blancs gagnent, comme la barre d'évaluation avec les Blancs en
  bas. Médiane à 50 % en `--border`, points de 4 px de rayon dans la couleur de la
  catégorie, trait du coup courant de 2 px en `--accent`, infobulle « 12. Cf3 » ou
  « 12… Cf6 ».
- **R9.** Carte du coup : « Fxf7+ est un coup brillant », « Cd5 est excellent »,
  « e4 est le meilleur coup », « Cf3 est un très bon coup », « Cf3 est un bon
  coup », « e4 est un coup de théorie (Ruy Lopez) », « Rh1 est un coup forcé »,
  « h3 est une imprécision », « Fd3 est une erreur », « Cf3 est une gaffe »,
  « Txe5 est une occasion manquée » (sans point final). « À partir de
  l'Imprécision » : Imprécision, Erreur, Gaffe et Occasion manquée ; le texte
  gabarit est alors « Le meilleur coup était Fxf7+. ». Position initiale :
  « Position de départ », sans icône ni bouton.
- **R10.** Variante : celle du meilleur coup depuis la position avant le coup
  (MultiPV 1), pour tous les coups, limitée à 10 demi-coups, avec les numéros
  (« Variante : 12. Cf3 Cc6 13. Fb5 »). Pas de ligne « Meilleur coup » séparée.
- **R11.** Prévisualisation d'un coup de la variante : coup en surbrillance sur
  l'échiquier et dans la variante, sans badge ni flèche ; barre d'évaluation sur
  l'évaluation en cache de la position, masquée sinon. ← → et les boutons de
  navigation quittent la prévisualisation et naviguent depuis le coup courant.
  « Retour à la partie » : bouton secondaire, visible seulement pendant la
  prévisualisation.
- **R12.** « Voir le meilleur coup » : position avant le coup avec la flèche verte,
  premier coup de la variante surligné ; « Retour à la partie » pour revenir.
- **R13.** Flèche verte du meilleur coup (précise le §4) : affichée sauf pour les
  coups Brillant, Excellent, Meilleur coup, Forcé et Théorie.
- **R14.** Liste des coups : icône à gauche du coup ; coup courant sur fond
  `--bg-elevated` arrondi ; partie commençant par un coup noir : cellule « … » côté
  Blancs.
- **R15.** Navigation (précise le §3 et le §4) : barre fixe en bas du panneau, dans
  les deux onglets, avec le bouton ⟲ à droite ; icônes SVG maison ; infobulles
  « Début », « Coup précédent », « Coup suivant », « Fin », « Retourner
  l'échiquier » ; boutons désactivés aux bornes ; clavier actif dans les deux
  onglets. L'orientation n'est pas mémorisée : elle revient à la couleur de
  l'utilisateur à chaque partie.
- **R16.** Mode Réessayer : invite « Trouve un meilleur coup pour les Blancs » (ou
  « les Noirs ») ; pendant le calcul, « Évaluation du coup… » et échiquier bloqué.
  Le premier coup de la MultiPV 1 est accepté sans moteur ; les autres sont évalués
  à la profondeur d'analyse, avec le cache des évaluations (lu et alimenté). Après
  « Bien joué ! », l'échiquier reste sur le coup tenté, bloqué, avec « Voir la
  solution » et « Quitter ». « Voir la solution » affiche la flèche verte du
  meilleur coup sur la position avant le coup, que le joueur peut ensuite jouer.
  « Quitter » ramène au coup revu ; toute navigation (clavier, boutons, liste,
  graphique) quitte le mode. Badge et flèche masqués ; barre d'évaluation sur la
  position affichée.
- **R17.** Position finale de mat ou de pat (précise P1) : barre pleine du côté du
  vainqueur avec « 1-0 » ou « 0-1 », à moitié avec « ½-½ » pour le pat.

## Décisions (validées le 2026-10-24) : import Chess.com / Lichess et filtres (piste A)

Options recommandées appliquées en l'absence de l'utilisateur, à relire.

- **I1.** « Mettre à jour » : bouton secondaire à côté du bouton principal
  « Importer », affiché seulement si un import réussi existe déjà pour cette
  plateforme et ce pseudo, avec la ligne « Dernière synchronisation :
  24/10/2026 15:40 ».
- **I2.** « Mettre à jour » reprend les parties commencées jusqu'à **24 h avant**
  le dernier import réussi (parties en cours au moment de l'import) ; les
  doublons qui en résultent s'affichent normalement dans le résumé.
- **I3.** Si le champ « Mes pseudos » de la plateforme est vide, le pseudo de
  l'import y est enregistré (couleur des parties recalculée, comme D5). Un
  pseudo déjà enregistré n'est jamais remplacé. Moment de l'enregistrement :
  voir I13.
- **I4.** Textes : libellés « Plateforme », « Pseudo », « Période » ; périodes
  « 1 mois », « 3 mois », « 12 mois », « Tout ». Progression : « Chess.com :
  recherche des archives… », « Chess.com : archive 3 / 12 », « Lichess :
  148 parties reçues ». Erreurs : « Pseudo introuvable sur Chess.com. » /
  « … sur Lichess. » ; 429 : « Chess.com limite les requêtes : nouvel essai
  dans 60 s… » (idem Lichess) ; après 3 nouveaux essais (4 requêtes en tout) :
  « Chess.com limite toujours les requêtes : réessaie plus tard. » ; autre
  réponse : « Chess.com ne répond pas correctement : réessaie plus tard. » ;
  réseau : « Erreur réseau : vérifie ta connexion. ». Annulation : résumé puis
  « Import annulé. » ; erreur en cours de route : message d'erreur et résumé
  partiel. « Importer » désactivé tant que le pseudo est vide. Plateforme par
  défaut : Chess.com, sauf si seul le pseudo Lichess est renseigné.
- **I5.** Fermer la modale (bouton ou Échap) pendant un import l'annule
  proprement ; les autres onglets sont bloqués pendant l'import.
- **I6.** Barre de filtres : `<select>` natifs aux couleurs du thème
  (« Plateforme », « Cadence », « Résultat ») et champs date « Du » / « Au »,
  sur une ligne (elle passe à la ligne si la largeur manque).
- **I7.** URL : `?plateforme=chesscom|lichess|pgn`,
  `cadence=bullet|blitz|rapide|classique|correspondance`,
  `resultat=victoire|nulle|defaite`, `du=AAAA-MM-JJ`, `au=AAAA-MM-JJ` ;
  valeurs invalides ignorées ; mise à jour en `replace` (pas d'entrée
  d'historique).
- **I12.** Fusion avec la piste C (2026-10-24, à relire) : le filtre
  « Plateforme » propose aussi « Bot » (en dernier, après « PGN ») pour les
  parties contre le bot, avec `plateforme=bot` dans l'URL.
- **I8.** Nouvelle variante de bouton **tertiaire** : sans bordure ni fond,
  texte `--text-muted`, `--text` au survol. « Réinitialiser » est désactivé
  sans filtre actif.
- **I9.** Compteur à droite de la barre : nombre de parties correspondant aux
  filtres (« 0 partie », « 1 partie », « 42 parties »). Sans résultat :
  « Aucune partie ne correspond aux filtres. » Sans aucune partie : barre
  masquée, message U3 inchangé.
- **I10.** « Afficher plus » : bouton secondaire centré sous le tableau, masqué
  quand tout est affiché ; retour à 50 parties à chaque changement de filtre ;
  non conservé dans l'URL.
- **I11.** « 1 mois » : même jour et même heure du mois précédent, en heure
  locale, ramené au dernier jour d'un mois plus court. Dates des filtres en
  heure locale, bornes incluses ; « Du » et « Au » se bornent mutuellement
  (`min` / `max`) ; une saisie incohérente donne 0 partie.

## Décisions (2026-10-24) : page Jouer (piste C)

Recommandations appliquées par défaut, l'utilisateur étant absent : **à relire**.

- **J1.** Avant la partie : intitulés « Niveau », « Couleur », « Cadence ».
  Paliers en liste verticale de 9 lignes « Club · ≈ 1600 » (groupe radio, ligne
  choisie sur `--bg-elevated` avec un bord gauche `--accent`). Cadences dans un
  `SegmentedControl` en grille 3 × 2. Bouton « Jouer » pleine largeur en bas.
- **J2.** Palier par défaut à la 1re visite : Club ≈ 1600.
- **J3.** Échiquier avant la partie : position initiale figée, orientée selon la
  couleur choisie (Blancs pour Aléatoire), bandeaux avec les noms (bot du palier
  choisi), pendules au temps initial si une cadence est choisie, barre masquée.
- **J4.** Pendant la partie : liste des coups en haut du panneau (deux colonnes
  comme sur la page Analyse, défilement sur le dernier coup). En bas, ligne 1
  « Indice (N) » et « Annuler le coup », ligne 2 « Abandonner » puis, à droite,
  l'œil et ⟲ (infobulles « Afficher l'évaluation » / « Masquer l'évaluation »,
  « Retourner l'échiquier »). Boutons texte secondaires ; l'œil et ⟲ sont des
  boutons icônes, comme la barre de navigation de la page Analyse. Pas de
  pré-coup.
- **J5.** Liste des coups en affichage seul, sans navigation dans la partie.
- **J6.** Bandeaux : mêmes noms que dans le PGN, sans Elo entre parenthèses.
- **J7.** Icône œil : œil ouvert quand la barre est masquée, œil barré quand elle
  est visible (`aria-pressed`).
- **J8.** Pendules : « 4:59 », avec les dixièmes sous 10 s (« 0:09.7 »).
- **J9.** Pendule active sur fond `--eval-white` avec texte `--bg` ; inactive sur
  `--bg-elevated` en `--text-muted` ; sous 10 s, fond `--result-loss` et texte
  blanc.
- **J10.** Modale de résultat : titre « Victoire », « Défaite » ou « Nulle », la
  cause dessous, puis « Voir le rapport d'analyse » (principal) et « Nouvelle
  partie ». Le bouton « Fermer » est gardé pour revoir la position finale ; le
  panneau reprend alors le résultat, la cause et les deux boutons.
- **J11.** « Nouvelle partie » ramène au panneau d'avant-partie, derniers choix
  présélectionnés.
- **J12.** Modale « Abandonner la partie ? » : option de `Modal` qui masque
  « Fermer » (Échap = Continuer) ; « Abandonner » en principal, « Continuer » en
  secondaire.
- **J13.** Quitter la page pendant une partie : même modale, titre « Quitter la
  partie en cours ? », texte « Elle sera perdue. », boutons « Quitter »
  (principal) et « Continuer ». Rechargement ou fermeture de l'onglet : boîte
  native du navigateur (texte non personnalisable). La partie et les pendules
  continuent derrière ces modales.
- **J14.** Choix faits à l'implémentation, au plus cohérent avec l'existant :
  - couleur aussi en `SegmentedControl` pleine largeur (grille de 3), aligné
    sur la cadence ;
  - réglages enregistrés à chaque changement, comme la profondeur d'analyse ;
  - dernier coup surligné dans la liste (`--bg-elevated`), comme le coup
    courant de la page Analyse ;
  - modales de la page Jouer larges de 440 px (option `className` de
    `Modal`), boutons alignés à droite, « Abandonner » / « Quitter » avant
    « Continuer » ;
  - résultat dans le panneau : titre 18 px gras, cause en `--text-muted`,
    boutons empilés pleine largeur ;
  - « Voir le rapport d'analyse » désactivé jusqu'à l'enregistrement de la
    partie (quelques millisecondes ; il le reste si l'enregistrement échoue) ;
  - après un mat ou un pat, la barre (si l'œil est actif) montre le résultat
    comme sur la page Analyse (R17) ;
  - Rapport : ligne « Indices : N · Annulations : N » centrée sous les tuiles,
    en 12 px `--text-muted`.

## Décisions (2026-10-24) : coach (piste B)

Options recommandées, appliquées en l'absence de l'utilisateur, à relire.

- **K1.** Bloc Coach de la carte du coup : paragraphe simple sous la phrase
  titre, sans libellé, pour Imprécision, Erreur, Gaffe, Occasion manquée,
  Brillant et Excellent. Il remplace le texte « Le meilleur coup était … ».
- **K2.** Avant le premier token : « Le coach réfléchit… » en `--text-muted`.
- **K3.** La génération démarre quand le coup devient courant avec l'onglet
  Coups affiché (carte visible). Changer de coup ou d'onglet, ou passer en mode
  Réessayer, l'abandonne (rien en cache) ; elle reprend au retour.
- **K4.** Repli et réponses rejetées ne sont jamais mis en cache. Ollama
  injoignable, erreur d'Ollama (modèle introuvable…) ou aucun modèle installé :
  texte de repli et « Explication simplifiée (coach hors ligne) » ; réponse
  rejetée : « Explication simplifiée ». La mention suit le texte, sur sa propre
  ligne, en `--text-muted`.
- **K5.** Fichiers : `services/coach/explainMove.ts` (orchestration : modèle,
  cache, faits, streaming, validation, repli), état dans `analysisStore` (il
  possède le moteur et le coup courant), composant
  `components/analysis/CoachText.tsx`.
- **K6.** Réglages, section « Coach » sous « Analyse ». Première ligne : point
  vert ou gris et « Coach disponible » / « Coach hors ligne » ; hors ligne, rien
  d'autre. En ligne : liste déroulante « Modèle » (ordre alphabétique),
  enregistrement immédiat et confirmation « Modèle enregistré » ; sans modèle :
  « Aucun modèle installé. Installe-en un avec `ollama pull qwen3:8b`. »
  (commande en police monospace).
- **K7.** Modèle enregistré qui n'est plus installé : le modèle par défaut est
  utilisé (qwen3:8b, sinon le premier par ordre alphabétique), sans message.
- **K8.** État et liste des modèles rafraîchis à l'ouverture de la page, puis
  toutes les 30 s.

## Décisions (2026-10-24) : réglages et finitions (phase 4)

Options recommandées, appliquées en l'absence de l'utilisateur, à relire.

- **F1.** Réglages : une seule convention, l'enregistrement immédiat. Les pseudos
  s'enregistrent à la sortie du champ (ou sur Entrée) si la valeur a changé, avec
  la confirmation « Pseudos enregistrés » ; le bouton « Enregistrer » de U8 est
  retiré.
- **F2.** Section « Sons » en dernier : interrupteur « Sons activés » (composant
  commun `Switch`, `role="switch"`, piste de 36 × 20 px, `--accent` activé,
  `--border` désactivé, pastille blanche), activé par défaut (réglage
  `soundEnabled`), confirmation « Réglage enregistré ».
- **F3.** Focus clavier : règle globale `:focus-visible`, contour de 2 px
  `--accent-hover` décalé de 2 px. Pour qu'il ne soit jamais coupé : autour du
  groupe entier pour les boutons segmentés (l'option qui a le focus est la verte,
  le contour y serait peu visible), rentré (décalage négatif) dans la liste des
  coups, et marge de 4 px de chaque côté de l'onglet Rapport.
- **F4.** Transitions : token `--transition` (150 ms `ease`) sur la couleur, le
  fond et la bordure des éléments interactifs (boutons, liens, onglets, options,
  lignes de liste). Modales : fondu et montée de 8 px en 200 ms à l'ouverture.
  Pas d'animation du contenu au changement d'onglet.
- **F5.** `prefers-reduced-motion: reduce` coupe toutes les transitions et
  animations CSS (barre d'évaluation et modales comprises) et l'animation des
  pièces de chessground.
- **F6.** « Sans pendule » sur deux lignes à 1024 px (page Jouer) : laissé tel
  quel (pas de débordement).

## Décisions (2026-10-24) : sons (phase 4)

Options recommandées, appliquées en l'absence de l'utilisateur, à relire.

- **S1.** Sons choisis dans deux packs CC0 de Kenney (kenney.nl), copiés tels quels
  et renommés, en `.ogg` de 5 à 12 Ko : *Impact Sounds* (coup : bois léger ;
  capture : bois lourd ; échec : métal léger ; roque : planche ; fin de partie :
  cloche) et *Interface Sounds* (promotion, début de partie, coup refusé).
  Correspondance exacte des fichiers dans `public/sounds/LICENSE.md`. L'écoute
  préalable prévue à l'origine n'a pas eu lieu : l'utilisateur peut les remplacer.
- **S2.** Lecture par Web Audio : les huit fichiers sont téléchargés et décodés au
  démarrage de l'application, chaque lecture crée une source (sons superposables,
  sans latence). Le contexte audio est réveillé au premier clic ou à la première
  touche (règle des navigateurs). Un son qui n'a pas pu être chargé reste muet.
  Volume du fichier, sans réglage de volume.
- **S3.** Réglage suivi en direct (changement pris en compte sans recharger) ; rien
  ne joue tant qu'il n'est pas lu.
- **S4.** Page Jouer : le coup qui termine la partie (mat, pat, nulle) joue son son
  puis celui de fin de partie, en même temps ; l'abandon et la perte au temps jouent
  la fin de partie. « Annuler le coup » est muet.
- **S5.** Page Analyse : le pas en arrière joue le son du coup repris (celui qu'on
  quitte). Le clic dans la liste des coups est traité comme un saut (muet), comme le
  graphique. Les prévisualisations de la variante et « Voir le meilleur coup » sont
  muettes.
- **S6.** Mode Réessayer : le son est joué au verdict (après l'évaluation), pas au
  moment où la pièce est posée ; rien si l'évaluation est abandonnée (navigation).
- **S7.** « Coup illégal » : l'échiquier n'accepte que les coups légaux (la pièce
  revient à sa case sans événement), le son « coup refusé » ne sert donc qu'au mode
  Réessayer.

## Décisions (2026-10-24) : résumé du coach (phase 4)

Options recommandées, appliquées en l'absence de l'utilisateur, à relire.

- **K9.** Bloc « Résumé du coach » tout en haut de l'onglet Rapport, au-dessus de
  « Ouverture » ; titre au style du libellé « Ouverture » (12 px gras,
  `--text-muted`), texte dessous.
- **K10.** Sans résumé : bouton secondaire « Générer le résumé ». Un résumé déjà
  en cache pour le modèle courant s'affiche directement, sans bouton (rien
  n'est affiché sous le titre pendant cette vérification).
- **K11.** Pendant la génération : « Le coach réfléchit… », puis le texte en
  streaming ; bouton masqué.
- **K12.** Mentions de K4 : « Explication simplifiée » (réponse rejetée) et
  « Explication simplifiée (coach hors ligne) » (Ollama indisponible).
- **K13.** Après un repli (jamais mis en cache) : pas de bouton ; il revient à
  la réouverture de la page.
- **K14.** Changer d'onglet ou de partie pendant la génération l'abandonne (rien
  en cache), comme K3 ; le bouton revient au retour. Un résumé terminé reste
  affiché d'un onglet à l'autre.
- **K15.** Erreur inattendue : retour au bouton. État dans `analysisStore`,
  composant `components/analysis/CoachSummary.tsx`.

## Décisions (2026-10-24) : revue finale (phase 4)

Options recommandées, appliquées en l'absence de l'utilisateur, à relire.

- **U9.** Liste des parties (précise le §5) : colonne « Précision » après
  « Résultat ». Elle donne la précision de l'utilisateur (« 87,4 »), ou celles
  des deux camps « Blancs – Noirs » (« 87,4 – 72,1 ») si sa couleur est inconnue,
  comme la colonne Adversaire (U1) ; « — » pour un camp sans précision. Seule
  compte l'analyse à la profondeur des réglages (B5) : sans elle, la cellule est
  vide. Chiffres tabulaires. Le bouton secondaire devient « Voir le rapport »
  quand cette analyse existe, « Analyser » sinon.
- **I13.** Le pseudo de l'import (I3) n'est enregistré qu'une fois trouvé par la
  plateforme, c'est-à-dire à sa première réponse réussie, avant l'enregistrement
  des parties (dont il donne la couleur). Pseudo introuvable, erreur (réseau,
  limite de requêtes…) ou annulation avant cette réponse : il n'est pas
  enregistré.

## Décisions (validées le 2026-11-23) : flèches et cases au clic droit

Reprise du comportement de chess.com, mesuré sur son échiquier d'analyse
(`src/components/board/annotations.ts`). Seuls la forme, les couleurs et les
gestes sont repris, aucun code ni élément graphique.

- **E1.** Forme des flèches, en fraction de case : départ à 0,36 du centre de la
  case de départ, pointe au centre de la case d'arrivée, corps de 0,22 de large,
  tête de 0,52 de large sur 0,36 de long. Tous les angles sont possibles. Un saut
  de cavalier donne une flèche coudée : d'abord les deux cases, puis la dernière,
  le coude au centre de la case intermédiaire.
- **E2.** Couleurs selon la touche tenue au relâchement (Alt l'emporte sur Ctrl,
  Ctrl sur Maj ; Cmd ne change rien) : flèches orange sans touche, vertes avec
  Maj, rouges avec Ctrl, bleues avec Alt ; cases rouges sans touche, vertes avec
  Maj, orange avec Ctrl, bleues avec Alt. Opacité 0,8 (et 0,8 en plus pour les
  flèches).
- **E3.** Gestes : glisser au clic droit dessine une flèche, cliquer (ou revenir
  sur la case de départ) colore la case. Rien ne s'affiche pendant le glisser ;
  relâché hors de l'échiquier, rien n'est dessiné. Le même dessin dans la même
  couleur l'efface ; dans une autre couleur, il le remplace et passe au-dessus.
- **E4.** Un clic gauche sur l'échiquier (case vide, pièce, coup joué) efface les
  dessins de la position affichée, et d'elle seule. Un clic gauche ou un
  changement de position pendant le glisser l'annule.
- **E5.** Les dessins appartiennent à la position : ils disparaissent quand on
  change de position et reviennent quand on y retourne. Ils restent en mémoire
  tant que la page est ouverte (rien en base) et repartent de zéro avec une autre
  partie (page Analyse), une nouvelle partie (page Jouer) ou un autre puzzle
  (page Problèmes).
- **E6.** Cases colorées sous les pièces, par-dessus le dernier coup, l'indice et
  l'échec. Flèches au-dessus des pièces, sous la pièce qu'on fait glisser et sous
  les badges de classification. Les flèches de l'application (meilleur coup,
  indice) ont la même forme, avec leurs couleurs (§1), sous les flèches dessinées
  à la main.
- **E7.** Différences qui restent : Maj + clic gauche ne déplace pas de pièce
  (geste réservé par chessground), et rien ne se dessine au doigt (l'application
  vise l'ordinateur).
