# Coach — PROPOSITION (en attente de validation)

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
| **Pièce non défendue** | Pièce (hors pions et roi) défendue par aucune pièce, même si elle n'est pas attaquée. Signalée seulement si elle devient la cible d'un motif dans la PV. |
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
  `think: false` pour les modèles à raisonnement.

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

## Questions ouvertes

- **C1.** Le coach **tutoie** ou **vouvoie** ? *Recommandation : tutoiement.*
- **C2.** Explications générées **à la demande** (clic sur un coup) ou **pour toutes
  les erreurs dès la fin de l'analyse** ? *Recommandation : à la demande, puis mise en
  cache.*
- **C3.** Le coach commente-t-il aussi les bons coups (Brillant, Excellent) ?
  *Recommandation : oui, une phrase courte.*
- **C4.** Un résumé global de la partie par le coach (3 à 5 phrases, à partir des
  compteurs et des moments clés) ? *Recommandation : oui, en phase 4.*
