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
| `--eval-white` | `#ffffff` / `--eval-black` `#403d39` | barre d'évaluation |
| `--radius` | `6px` | arrondis |

Police : pile système (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
sans-serif`), sans police externe. Chiffres tabulaires pour la précision et les
pendules.

## 2. Couleurs et icônes de classification

Icônes **dessinées par nous** en SVG (`src/icons/`) : un disque coloré de 18 px avec
un glyphe blanc. Elles s'affichent dans la liste des coups, dans la carte du coup et
en badge sur le coin haut-droit de la case d'arrivée, sur l'échiquier.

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
│ Réglag.│ └──┘└──────────────────────────────────────┘  │                      │
│        │  Bandeau joueur du bas                        │                      │
│ ●Ollama│                                               │                      │
└────────┴───────────────────────────────────────────────┴──────────────────────┘
```

- **Barre latérale** : nom de l'app « Chess Trainer » en texte simple (pas de logo),
  puis les liens Parties / Analyse / Jouer / Réglages avec icône et libellé. En bas,
  l'état d'Ollama : point vert « Coach disponible » ou point gris « Coach hors
  ligne ».
- **Échiquier** : pièces **cburnett** (assets fournis par chessground), coordonnées
  à l'intérieur des cases, animations chessground de 200 ms. Bouton « Retourner
  l'échiquier » (icône ⟲) dans le panneau droit.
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
  Coller un PGN / Fichier PGN / Chess.com ou Lichess (pseudo).
- Barre de filtres : plateforme, cadence (bullet, blitz, rapide, classique,
  correspondance), résultat (victoire, nulle, défaite), période (du… au…).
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

## 7. Page Réglages (`/reglages`)

Mes pseudos (Chess.com, Lichess), profondeur d'analyse (14 / 18 / 22), modèle Ollama
(liste issue de `/api/tags`, avec l'état de la connexion), sons activés oui/non.

## 8. Sons

Reportés en **phase 4**. Des sons libres de droits candidats (CC0) seront soumis à
l'écoute de l'utilisateur avant intégration. Aucun son avant cela.
