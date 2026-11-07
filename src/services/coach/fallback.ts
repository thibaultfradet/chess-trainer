// Template text when the coach is offline or its answer is rejected,
// docs/COACH.md §5 and decisions C24, C25, and template summary of a game,
// decision C32. Built from the facts only.
import type { Color, Role } from "chessops";
import type {
  MotifFact,
  MoveFacts,
  PieceFact,
  Side,
} from "../../domain/facts.ts";
import type { GameFacts } from "../../domain/gameFacts.ts";
import type { Classification } from "../../domain/types.ts";
import { fr } from "../../i18n/fr.ts";

const labels = fr.coach.fallback;
const names = fr.coach.facts.motifs;

/** Sentences after the best move, at most (decision C24). */
export const FALLBACK_MAX_SENTENCES = 2;

const ROLE_OF_NAME = new Map<string, Role>(
  Object.entries(fr.coach.facts.pieces).map(([role, name]) => [
    name,
    role as Role,
  ]),
);

const roleOf = (piece: PieceFact): Role => ROLE_OF_NAME.get(piece.piece)!;

/** `le fou e4`, `la tour a8`, `le roi` (the king without its square). */
function the(piece: PieceFact): string {
  const role = roleOf(piece);
  return role === "king"
    ? labels.the.king
    : `${labels.the[role]} ${piece.square}`;
}

/** `du fou e4`, `de la tour a8`, `du roi`. */
function of(piece: PieceFact): string {
  const role = roleOf(piece);
  return role === "king"
    ? labels.of.king
    : `${labels.of[role]} ${piece.square}`;
}

/** `a`, `a et b`, `a, b et c`. */
function list(items: readonly string[]): string {
  return items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")}${labels.and}${items.at(-1)}`;
}

/** A motif as a noun phrase; null for the motifs without sentence. */
function motifPhrase(motif: MotifFact): string | null {
  const phrases = labels.motifs;
  switch (motif.type) {
    case names.hanging:
      return phrases.hanging(the(motif.piece));
    case names.fork:
      return phrases.fork(of(motif.attacker), list(motif.targets.map(the)));
    case names.absolutePin:
    case names.relativePin:
      return phrases.pin(of(motif.pinned), the(motif.pinner));
    case names.skewer:
      return phrases.skewer(
        of(motif.front),
        of(motif.back),
        the(motif.attacker),
      );
    case names.discoveredAttack:
      return phrases.discoveredAttack(of(motif.attacker), the(motif.target));
    case names.discoveredCheck:
      return phrases.discoveredCheck(of(motif.attacker));
    case names.doubleCheck:
      return phrases.doubleCheck(list(motif.checkers.map(of)));
    case names.overload:
      return phrases.overload(of(motif.defender), list(motif.defended.map(of)));
    case names.promotionThreat:
      return phrases.promotionThreat(of(motif.pawn));
    case names.undefended:
    case names.imminentMate:
    case names.backRankMate:
      return null;
  }
}

/** Announced mate of a side among motifs, as a sentence. */
function mateSentence(
  motifs: readonly MotifFact[],
  winner: string,
  sentence: (moves: number, backRank: boolean) => string,
): string | null {
  for (const motif of motifs) {
    if (
      (motif.type === names.imminentMate ||
        motif.type === names.backRankMate) &&
      motif.winner === winner
    ) {
      return sentence(motif.moves, motif.type === names.backRankMate);
    }
  }
  return null;
}

/** First motif with a sentence, as a noun phrase. */
function firstPhrase(motifs: readonly MotifFact[]): string | null {
  for (const motif of motifs) {
    const phrase = motifPhrase(motif);
    if (phrase !== null) {
      return phrase;
    }
  }
  return null;
}

/**
 * Sentences of an error, by priority: mate allowed then missed, ignored
 * threat, pieces en prise, motif allowed, motif missed.
 */
function errorSentences(facts: MoveFacts): string[] {
  const opponent =
    facts.side === fr.coach.facts.sides.white
      ? fr.coach.facts.sides.black
      : fr.coach.facts.sides.white;
  const allowed = firstPhrase(facts.allowed);
  const missed = firstPhrase(facts.missed);
  const sentences = [
    mateSentence(facts.allowed, opponent, labels.mateAllowed),
    mateSentence(facts.missed, facts.side, labels.mateMissed),
    facts.threatIgnored ? labels.threat(facts.threatIgnored.san) : null,
    facts.hanging.length > 0
      ? labels.hanging(list(facts.hanging.map(the)))
      : null,
    allowed === null ? null : labels.allowed(allowed),
    missed === null ? null : labels.missed(missed),
  ];
  return sentences.filter((sentence) => sentence !== null);
}

/** Template text of a move explained by the coach (decision C24). */
export function fallbackText(
  facts: MoveFacts,
  classification: Classification,
): string {
  if (classification === "brilliant") {
    return labels.brilliant;
  }
  if (classification === "excellent") {
    return labels.excellent;
  }
  return [
    fr.pages.analysis.card.bestWas(facts.best.san),
    ...errorSentences(facts).slice(0, FALLBACK_MAX_SENTENCES),
  ].join(" ");
}

const summaryLabels = fr.coach.summary;

const SIDE_COLORS: readonly { side: Side; color: Color }[] = [
  { side: fr.coach.facts.sides.white, color: "white" },
  { side: fr.coach.facts.sides.black, color: "black" },
];

/** Errors of the summary sentence, in its order (decision C32). */
const SUMMARY_ERRORS = ["blunder", "mistake", "miss", "inaccuracy"] as const;

const accuracyFormat = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Accuracy sentence, null without the accuracy of the user. */
function accuracySentence(facts: GameFacts): string | null {
  const format = (side: Side) => {
    const accuracy = facts.accuracy[side];
    return accuracy === undefined ? null : accuracyFormat.format(accuracy);
  };
  if (facts.userSide !== undefined) {
    const opponent = SIDE_COLORS.find(({ side }) => side !== facts.userSide)!;
    const user = format(facts.userSide);
    const other = format(opponent.side);
    if (user === null) {
      return null;
    }
    return other === null
      ? summaryLabels.userAccuracy(user)
      : summaryLabels.accuracy(user, other);
  }
  const sides = SIDE_COLORS.flatMap(({ side, color }) => {
    const accuracy = format(side);
    return accuracy === null
      ? []
      : [summaryLabels.sideAccuracy(summaryLabels.sides[color], accuracy)];
  });
  return sides.length === 0
    ? null
    : summaryLabels.sidesAccuracy(sides.join(", "));
}

/** `1 gaffe, 2 erreurs et 3 imprécisions`, null without any error. */
function errorCounts(counts: Record<string, number>): string | null {
  const parts = SUMMARY_ERRORS.flatMap((classification) => {
    const count = counts[fr.classifications[classification]] ?? 0;
    return count > 0 ? [summaryLabels.counts[classification](count)] : [];
  });
  return parts.length === 0 ? null : list(parts);
}

/** Errors sentences: the user's, or one per side when it is unknown. */
function errorsSentences(facts: GameFacts): string[] {
  if (facts.userSide !== undefined) {
    const counts = errorCounts(facts.counts[facts.userSide]);
    return [
      counts === null ? summaryLabels.noErrors : summaryLabels.errors(counts),
    ];
  }
  return SIDE_COLORS.map(({ side, color }) => {
    const counts = errorCounts(facts.counts[side]);
    const name = summaryLabels.sides[color];
    return counts === null
      ? summaryLabels.sideNoErrors(name)
      : summaryLabels.sideErrors(name, counts);
  });
}

/** Key moments sentence, null without any. */
function momentsSentence(facts: GameFacts): string | null {
  const moments = facts.keyMoments.map((moment) =>
    summaryLabels.moment(
      moment.number,
      moment.played.san,
      moment.played.classification,
      moment.best,
    ),
  );
  if (moments.length === 0) {
    return null;
  }
  return moments.length === 1
    ? summaryLabels.oneMoment(moments[0]!)
    : summaryLabels.moments(list(moments));
}

/**
 * Template summary of a game (decision C32): accuracy, opening, errors and
 * key moments, each sentence left out when it has nothing to say.
 */
export function summaryFallbackText(facts: GameFacts): string {
  return [
    accuracySentence(facts),
    facts.opening === undefined ? null : summaryLabels.opening(facts.opening),
    ...errorsSentences(facts),
    momentsSentence(facts),
  ]
    .filter((sentence) => sentence !== null)
    .join(" ");
}
