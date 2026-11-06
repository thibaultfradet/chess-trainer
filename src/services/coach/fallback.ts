// Template text when the coach is offline or its answer is rejected,
// docs/COACH.md §5 and decisions C24, C25. Built from the facts only.
import type { Role } from "chessops";
import type { MotifFact, MoveFacts, PieceFact } from "../../domain/facts.ts";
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
