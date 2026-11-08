# Coach — VALIDÉ

## Règle critique

Le LLM **n'analyse jamais** la position. Il reçoit des faits calculés par Stockfish
et du code déterministe, et il les reformule. Rien d'autre.

## 1. Faits calculés (`domain/facts.ts`)

Pour un coup donné, on construit un objet `MoveFacts` typé :

```ts
interface MoveFacts {
  ply: number; side: 'blancs' | 'noirs';
  played: { san: string; classification: Classification };
  evalBefore: EvalView; evalAfter: EvalView;        // cp ou mat, + win% du joueur
  winLoss: number;
  best: { san: string; pv: string[] };               // PV en SAN, 6 demi-coups max
  materialDelta: { afterPv: number; pieces: string[] }; // bilan matériel le long de la PV
  allowed: Motif[];   // motifs que le coup joué permet à l'adversaire (sur sa meilleure réponse)
  missed: Motif[];    // motifs que le meilleur coup aurait créés
  hanging: PieceRef[];// pièces du joueur en prise après le coup
  threatIgnored?: Motif; // menace adverse présente avant le coup et non parée
  opening?: string;
}
```

## 2. Motifs tactiques détectés

La détection utilise les bitboards de chessops (`attacks`, `between`, `ray`) et une
**SEE** (évaluation statique des échanges). Chaque motif est un module pur et testé
sur des positions FEN de référence, positives et négatives.

| Motif | Détection |
|---|---|
| **Pièce en prise** | Pièce attaquée, et SEE < 0 sur sa case : non défendue, ou attaquée par une pièce de moindre valeur. |
| **Pièce non défendue** | Pièce (hors pions et roi) défendue par aucune pièce, même si elle n'est pas attaquée. Signalée seulement si elle devient la cible d'un motif créé par le premier coup de la ligne (décision C37). |
| **Fourchette** | Après le coup, une pièce attaque au moins 2 cibles « rentables » : roi, pièce de valeur supérieure à l'attaquant, ou pièce en prise. Cas du pion et du cavalier inclus. |
| **Clouage** | Une pièce à longue portée vise, à travers une seule pièce adverse, le roi (clouage absolu) ou une pièce de valeur supérieure (clouage relatif). |
| **Enfilade** | Même alignement, mais la pièce de devant vaut plus que celle de derrière (ou c'est le roi en échec). |
| **Attaque à la découverte** | Le coup déplace une pièce qui masquait une ligne d'une pièce à longue portée alliée ; la ligne découverte touche une cible rentable. Cas particulier : **échec à la découverte**. |
| **Échec double** | Deux pièces donnent échec après le coup. |
| **Mat imminent** | Le moteur annonce un mat en N ≤ 5, pour ou contre le joueur. Sous-type **mat du couloir** si le roi mis en échec est sur sa 1re ou 8e rangée, sans case de fuite à cause de ses propres pions. |
| **Surcharge** | Un défenseur protège seul au moins 2 pièces ou cases attaquées. |
| **Menace de promotion** | Pion sur la 7e ou la 2e rangée avec la case de promotion libre ou capturable. |
| **Menace ignorée** | « Coup nul » simulé : on donne le trait à l'adversaire dans P0 et on le laisse jouer (moteur, profondeur 10). Si cela lui fait gagner au moins 2 points de matériel ou mater, c'est une menace. Elle est « ignorée » si elle reste exécutable après le coup joué. |

Les motifs sont recherchés sur deux séquences : la meilleure réponse adverse au coup
joué (ce que le coup a **permis**) et le meilleur coup du moteur (ce qui a été
**manqué**).

## 3. Prompt (Ollama `/api/chat`)

- **System** (français) : « Tu es un coach d'échecs bienveillant et pédagogue. Tu
  reçois des FAITS en JSON calculés par un moteur. Tu les reformules en 2 à 4 phrases
  simples. Tu n'inventes AUCUN coup, AUCUNE menace et AUCUNE évaluation absents des
  faits. Tu ne cites que des coups présents dans les faits. Pas de notation
  inventée. »
- **User** : le JSON `MoveFacts` et la consigne de forme.
- Options : `temperature: 0.3`, `stream: true` (affichage progressif), et
  `think: false`, envoyé à tous les modèles (il coupe le raisonnement de ceux qui en
  ont un).

## 4. Validation de la sortie (`services/coach/validate.ts`)

On extrait tous les tokens de la réponse qui ressemblent à de la notation (regex SAN
FR et EN). S'il en apparaît un qui ne figure pas dans les faits (coup joué,
meilleur coup, PV), la réponse est **rejetée** et remplacée par le texte de repli,
avec la mention « explication simplifiée ».

## 5. Repli sans Ollama (`services/coach/fallback.ts`)

Texte gabarit construit à partir des faits, par exemple :
« Imprécision. Le meilleur coup était Cf3 (variante : Cf3 d5 exd5). Ton coup laisse
le fou e4 en prise. » L'application fonctionne entièrement sans Ollama. Un indicateur
d'état (point vert ou gris) signale la disponibilité, via `/api/tags`.

## 6. Modèles Ollama recommandés (Mac M4, 16 Go)

| Modèle | Taille | Français | Remarque |
|---|---|---|---|
| **qwen3:8b** (déjà installé) | 5,2 Go | Bon | Rapide. `think:false` obligatoire. **Défaut proposé.** |
| gemma3:12b | ≈ 8 Go | Très bon | Meilleure qualité de rédaction, plus lent, reste dans 16 Go. |
| mistral-nemo:12b | ≈ 7 Go | Très bon | Modèle à l'origine française, ton naturel. |
| llama3.1:8b | 4,7 Go | Moyen | Déconseillé pour le français. |

Modèle configurable dans les réglages : liste remplie depuis `/api/tags`.

## Décisions (validées le 2026-10-24)

- §1 à §6 validés tels quels.
- **C1.** Le coach **tutoie**.
- **C2.** Explication générée **à la demande** (sélection d'un coup), en streaming,
  puis mise en cache dans `coachTexts`.
- **C3.** Le LLM commente les erreurs (Imprécision, Erreur, Gaffe, Occasion manquée)
  et les coups **Brillant** et **Excellent** (une phrase courte). Les autres coups ont
  un texte gabarit, sans LLM.
- **C4.** Résumé global de la partie par le coach : oui, en **phase 4**.

## Décisions (2026-10-24) : piste Coach

Options recommandées, appliquées en l'absence de l'utilisateur, à relire.

Motifs (§2) :

- **C5.** Un motif n'est retenu que s'il n'existait pas avant le coup étudié (la
  meilleure réponse adverse pour `allowed`, le meilleur coup pour `missed`).
  `missed` est vide quand le coup joué est le meilleur coup du moteur.
- **C6.** Les pions comptent comme des pièces pour la pièce en prise, les cibles
  de fourchette, le clouage, l'enfilade et la surcharge ; seule la pièce non
  défendue les exclut.
- **C7.** Surcharge : un défenseur qui protège seul au moins 2 pièces attaquées.
  Les « cases attaquées » ne sont pas détectées.
- **C8.** Mat du couloir (strict) : roi mat sur la 1re ou la 8e rangée, toutes les
  cases devant lui occupées par ses propres pions.
- **C9.** Menace ignorée, gain : bilan matériel de l'adversaire après les
  4 premiers demi-coups de la PV du coup nul (profondeur 10) ≥ 2 points (comme la
  règle A7 du Brillant), ou mat annoncé en 5 coups ou moins. Pas de coup nul
  quand le joueur est en échec.
- **C10.** Menace ignorée, « encore exécutable » : le premier coup de la menace
  est légal après le coup joué ; on le joue, et le moteur (profondeur 10)
  confirme encore le gain selon C9 (bilan sur 4 demi-coups à partir de ce coup,
  ou mat en 5 coups ou moins, ce coup compris).
- **C11.** Les recherches de profondeur 10 utilisent le moteur de la page Analyse
  (MultiPV 1) ; leurs résultats sont mis en cache dans `evaluations`. Une
  évaluation en cache au moins aussi profonde (celle de l'analyse, par exemple) est
  utilisée à leur place, comme pour le pipeline d'analyse (ANALYSIS B1).

Faits (§1) :

- **C12.** `evalBefore` et `evalAfter` du point de vue du joueur :
  `{ pawns }` en pions à 1 décimale, ou `{ mateIn }` signé (positif : le joueur
  mate ; 0 : la position est mat), avec `winPercent`, le win% du joueur arrondi
  à l'entier. `winLoss` est arrondi à l'entier.
- **C13.** Champ ajouté : `reply: { san, pv, materialDelta }`, la meilleure
  réponse adverse au coup joué (6 demi-coups), absent quand la partie est finie
  après le coup. `materialDelta` reste sur `best.pv`.
- **C14.** `materialDelta` : `afterPv` est le bilan matériel du joueur en fin de
  ligne moins son bilan dans P0 ; `pieces` liste les pièces prises le long de la
  ligne, au format « fou e4 (noirs) ».
- **C15.** Clés du JSON en anglais, valeurs en français : pièces (« fou »),
  camps (« blancs »), catégorie (« Gaffe »), types de motifs (« fourchette »,
  « clouage absolu »…). Une pièce s'écrit `{ piece, side, square }`.
- **C16.** `opening` : nom de la position avant le coup si elle est dans la base
  d'ouvertures, absent sinon.
- **C17.** `threatIgnored` : `{ san, pv, gain | mateIn, motifs }`, soit le coup
  menaçant et sa PV (6 demi-coups) depuis la position du coup nul, le gain en
  points ou le mat en N, et les motifs créés par le coup menaçant.

Prompt (§3) :

- **C18.** System : le texte du §3, suivi de « Tu tutoies le joueur. Tu écris les
  coups en notation française (R, D, T, F, C), exactement comme dans les
  faits. ». Pour Brillant et Excellent, « en 2 à 4 phrases simples » devient
  « en une phrase courte ».
- **C19.** User : « Faits du coup (JSON) : », le JSON, puis « Explique ce coup au
  joueur en 2 à 4 phrases simples. » (« Félicite le joueur en une phrase
  courte. » pour Brillant et Excellent).

Validation (§4) :

- **C20.** Coups autorisés : coup joué, meilleur coup, `best.pv`, `reply`, coup et
  PV de la menace. Comparaison sans `+`, `#`, `=`, `!`, `?` (`0-0` lu `O-O`).
- **C21.** Une case seule (« e4 ») est acceptée si elle apparaît n'importe où dans
  les faits (coup, case d'une pièce, d'un motif ou d'une prise, et aussi nom de
  l'ouverture, par exemple « Polish Opening, with d5 »).
- **C22.** Notation anglaise (`Nf3`, `Bb5`…) rejetée, même si le coup existe dans
  les faits. `Rf1` se lit en français (roi).
- **C23.** Validation au fil du streaming (tokens complets, suivis d'un espace),
  puis sur le texte final ; la génération s'arrête au premier token invalide.
  Une réponse vide est rejetée.

Repli (§5) :

- **C24.** Ni catégorie ni variante (déjà dans la carte du coup). Erreurs :
  « Le meilleur coup était Cf3. », puis au plus 2 phrases, par priorité : mat
  (permis, puis manqué), menace ignorée, pièces en prise, motif permis, motif
  manqué.
- **C25.** Gabarits : « Ton coup laisse le fou e4 en prise. » ; « Tu n'as pas
  paré la menace Cxe5. » ; « Ton coup permet un mat en 3. » (« … (mat du
  couloir). ») ; « Tu avais un mat en 2. » ; « Ton coup permet à l'adversaire une
  fourchette du cavalier c7 sur le roi et la tour a8. » ; « Le meilleur coup
  créait un clouage du cavalier c6 par le fou b5. » ; même tournure pour les
  autres motifs (`src/i18n/fr.ts`) ; pas de phrase pour la pièce non défendue.
  Brillant : « Un vrai sacrifice, qui tient : bravo ! » ; Excellent : « C'était
  le seul bon coup : bien vu ! ». « Il permet » (proposition) devient « Ton coup
  permet », pour ne pas le confondre avec le meilleur coup.
- **C26.** Les astérisques de mise en forme Markdown que le modèle ajoute
  (`**Cxe5**`) sont retirés de la réponse affichée et mise en cache : la carte
  du coup ne rend pas le Markdown.

## Décisions (2026-10-24) : résumé de partie (C4, phase 4)

Options recommandées, appliquées en l'absence de l'utilisateur, à relire.

- **C27.** Moments clés : au plus 3 coups de l'utilisateur (des deux camps si sa
  couleur est inconnue), parmi Imprécision, Erreur, Gaffe et Occasion manquée :
  les 3 plus grosses pertes de win% (à égalité, le plus tôt), présentés dans
  l'ordre de la partie. De 0 à 3 selon la partie.
- **C28.** Chaque moment clé reprend les faits de la carte du coup (§1), menace
  ignorée comprise (recherches de profondeur 10, en cache comme C11).
- **C29.** Faits de partie (`domain/gameFacts.ts`), conventions de C15 :
  `userSide` (absent si la couleur est inconnue), `result` (« victoire des
  blancs », « victoire des noirs », « nulle » ; absent si `*`), `opening`
  (celui du rapport, R5), `accuracy` par camp à 1 décimale (camp absent sans
  précision), `counts` par camp et par catégorie (zéros omis), `keyMoments` :
  `number` (« 23. » ou « 23… »), `side`, `played`, `best` (le meilleur coup
  seul), `winBefore`, `winAfter`, `winLoss`, `allowed`, `missed`, `hanging`,
  `threatIgnored`. Ni variante ni évaluation en pions.
- **C30.** System : texte du §3 où « des FAITS en JSON calculés par un moteur.
  Tu les reformules en 2 à 4 phrases simples. » devient « des FAITS en JSON sur
  une partie entière, calculés par un moteur. Tu les reformules en un résumé de
  3 à 5 phrases simples. », suivi des phrases de C18. User : « Faits de la
  partie (JSON) : », le JSON, puis « Résume la partie au joueur en 3 à 5 phrases
  simples. », et « Tu ne sais pas quel camp il jouait : parle des Blancs et des
  Noirs. » si sa couleur est inconnue.
- **C31.** Validation : celle de C20 à C23. Coups autorisés : coup joué et
  meilleur coup de chaque moment clé, coup et PV de sa menace ignorée ; cases
  des faits. Le nombre de phrases n'est pas contrôlé.
- **C32.** Repli, une phrase par ligne ci-dessous, chacune omise si sans objet :
  « Ta précision : 87,4, contre 72,1 pour ton adversaire. » (« Ta précision :
  87,4. » sans celle de l'adversaire ; couleur inconnue : « Précision : Blancs
  87,4, Noirs 72,1. ») ; « Ouverture : Italian Game. » ; « Tu as fait 1 gaffe,
  2 erreurs et 3 imprécisions. » (ordre : gaffes, erreurs, occasions
  manquées, imprécisions ; sans erreur : « Tu n'as fait aucune erreur notable :
  bravo ! » ; couleur inconnue : « Les Blancs ont fait … » / « Les Noirs n'ont
  fait aucune erreur notable. ») ; « Le moment clé : 23. Fxe5 (Gaffe, meilleur
  coup Cf3). » ou « Les moments clés : 23. Fxe5 (Gaffe, meilleur coup Cf3) et
  31… Txd4 (Erreur, meilleur coup Dd2). ». Pas de phrase de motif.
- **C33.** Cache : `coachTexts` avec `ply = -1`. La clé ne contient pas la
  profondeur : après une réanalyse à une autre profondeur, l'ancien résumé
  reste servi (comme les explications des coups).
- **C34.** Fichiers : `domain/gameFacts.ts`, `services/coach/summarizeGame.ts`
  (orchestration, à la manière d'`explainMove.ts`), prompt et repli dans
  `prompt.ts` et `fallback.ts`. Dans `validate.ts`, `summaryAllowedTokens`
  s'ajoute à `allowedTokens` ; les deux partagent la construction des jetons
  autorisés à partir d'une liste de coups.

## Décisions (2026-10-24) : revue finale (phase 4)

Options recommandées, appliquées en l'absence de l'utilisateur, à relire.

- **C35.** Explication d'un coup dont la position d'après (ni mat ni pat) n'a
  pas d'évaluation en cache : pas d'appel au LLM, texte de repli et mention
  « Explication simplifiée ». Les faits n'auraient ni `reply`, ni `allowed`, ni
  évaluation réelle après le coup (le code y mettait 0,0). Le résumé de partie
  n'est pas concerné : ses moments clés n'ont pas d'évaluation en pions (C29).
- **C36.** C5 s'applique au mat imminent de `allowed` : il est omis si
  l'évaluation de P0 annonçait déjà un mat imminent (en 5 coups ou moins) de
  l'adversaire. Le mat de `missed` est inchangé.
- **C37.** Pièce non défendue (§2) : signalée si elle est la cible d'un motif
  créé par le premier coup de la ligne (meilleure réponse adverse pour
  `allowed`, meilleur coup pour `missed`), et non le long de toute la PV. Ce
  motif n'a pas de phrase de repli (C25).
