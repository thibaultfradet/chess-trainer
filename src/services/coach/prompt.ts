// Prompt of the coach, docs/COACH.md §3 and decisions C1, C3, C18, C19,
// and of the game summary, decision C30.
import type { MoveFacts } from "../../domain/facts.ts";
import type { GameFacts } from "../../domain/gameFacts.ts";
import type { Classification } from "../../domain/types.ts";
import type { ChatMessage } from "./ollamaClient.ts";

/** Categories explained by the coach, decision C3. */
const COACHED: ReadonlySet<Classification> = new Set([
  "inaccuracy",
  "mistake",
  "blunder",
  "miss",
  "brilliant",
  "excellent",
]);

/** Categories that only get a short praise, decision C3. */
const PRAISED: ReadonlySet<Classification> = new Set([
  "brilliant",
  "excellent",
]);

/** Whether the coach explains a move of this category. */
export function isCoached(classification: Classification): boolean {
  return COACHED.has(classification);
}

/** Whether the coach only praises a move of this category in one sentence. */
export function isPraise(classification: Classification): boolean {
  return PRAISED.has(classification);
}

/** Rules of §3 and decision C18, after the length of the answer. */
const RULES =
  "Tu n'inventes AUCUN coup, AUCUNE menace et AUCUNE évaluation absents des " +
  "faits. Tu ne cites que des coups présents dans les faits. Pas de " +
  "notation inventée. Tu tutoies le joueur. Tu écris les coups en " +
  "notation française (R, D, T, F, C), exactement comme dans les faits.";

/** System prompt: the text of §3, informal « tu » and French notation. */
export function systemPrompt(praise: boolean): string {
  const length = praise ? "en une phrase courte" : "en 2 à 4 phrases simples";
  return (
    "Tu es un coach d'échecs bienveillant et pédagogue. Tu reçois des FAITS " +
    `en JSON calculés par un moteur. Tu les reformules ${length}. ${RULES}`
  );
}

/** User message: the facts in JSON and the form expected. */
export function userPrompt(facts: MoveFacts, praise: boolean): string {
  const instruction = praise
    ? "Félicite le joueur en une phrase courte."
    : "Explique ce coup au joueur en 2 à 4 phrases simples.";
  return `Faits du coup (JSON) :\n${JSON.stringify(facts, null, 2)}\n\n${instruction}`;
}

/** Messages of the chat request explaining a move. */
export function coachMessages(
  facts: MoveFacts,
  classification: Classification,
): ChatMessage[] {
  const praise = isPraise(classification);
  return [
    { role: "system", content: systemPrompt(praise) },
    { role: "user", content: userPrompt(facts, praise) },
  ];
}

/** System prompt of the game summary (decision C30). */
export function summarySystemPrompt(): string {
  return (
    "Tu es un coach d'échecs bienveillant et pédagogue. Tu reçois des FAITS " +
    "en JSON sur une partie entière, calculés par un moteur. Tu les " +
    `reformules en un résumé de 3 à 5 phrases simples. ${RULES}`
  );
}

/** User message of the game summary: the facts in JSON and the form. */
export function summaryUserPrompt(facts: GameFacts): string {
  const unknownSide =
    facts.userSide === undefined
      ? " Tu ne sais pas quel camp il jouait : parle des Blancs et des Noirs."
      : "";
  return (
    `Faits de la partie (JSON) :\n${JSON.stringify(facts, null, 2)}\n\n` +
    `Résume la partie au joueur en 3 à 5 phrases simples.${unknownSide}`
  );
}

/** Messages of the chat request summarizing a game. */
export function summaryMessages(facts: GameFacts): ChatMessage[] {
  return [
    { role: "system", content: summarySystemPrompt() },
    { role: "user", content: summaryUserPrompt(facts) },
  ];
}
