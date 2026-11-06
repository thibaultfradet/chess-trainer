// Prompt of the coach, docs/COACH.md §3 and decisions C1, C3, C18, C19.
import type { MoveFacts } from "../../domain/facts.ts";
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

/** System prompt: the text of §3, informal « tu » and French notation. */
export function systemPrompt(praise: boolean): string {
  const length = praise ? "en une phrase courte" : "en 2 à 4 phrases simples";
  return (
    "Tu es un coach d'échecs bienveillant et pédagogue. Tu reçois des FAITS " +
    `en JSON calculés par un moteur. Tu les reformules ${length}. Tu ` +
    "n'inventes AUCUN coup, AUCUNE menace et AUCUNE évaluation absents des " +
    "faits. Tu ne cites que des coups présents dans les faits. Pas de " +
    "notation inventée. Tu tutoies le joueur. Tu écris les coups en " +
    "notation française (R, D, T, F, C), exactement comme dans les faits."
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
