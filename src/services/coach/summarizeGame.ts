// Summary of a game by the coach, docs/COACH.md decisions C4 and C27 to
// C33, docs/UI.md decisions K9 to K15: model, cache, game facts (with the
// facts of the key moments), streaming, validation and fallback. The LLM
// only rephrases the facts.
import type { Color } from "chessops";
import type { GameClassification } from "../../domain/classify.ts";
import {
  buildGameFacts,
  keyMomentFact,
  keyMomentMoves,
  type GameResultToken,
  type KeyMomentFact,
} from "../../domain/gameFacts.ts";
import {
  chooseModel,
  coachAnswer,
  moveFacts,
  type CoachNotice,
  type CoachUpdate,
  type ExplainMoveDeps,
} from "./explainMove.ts";
import { summaryFallbackText } from "./fallback.ts";
import { summaryMessages } from "./prompt.ts";
import { summaryAllowedTokens } from "./validate.ts";

/** `ply` of the summary in the `coachTexts` cache (decision C33). */
export const SUMMARY_PLY = -1;

export interface SummarizeGameRequest {
  gameId: string;
  analysis: GameClassification;
  /** Color of the user, null when unknown. */
  userColor: Color | null;
  result: GameResultToken;
  /** Analysis depth: the evaluations of the moves are read at it. */
  depth: number;
  /** Abandons the summary: it then rejects with the abort reason. */
  signal: AbortSignal;
  onUpdate(update: CoachUpdate): void;
}

/**
 * Summary of a game cached for the current model, null without any or
 * when Ollama is offline (decision K10).
 */
export async function cachedSummary(
  gameId: string,
  deps: Pick<ExplainMoveDeps, "listModels" | "savedModel" | "coachTexts">,
  signal: AbortSignal,
): Promise<string | null> {
  const model = await chooseModel(deps, signal);
  if (model === null) {
    return null;
  }
  const cached = await deps.coachTexts.get(gameId, SUMMARY_PLY, model);
  signal.throwIfAborted();
  return cached ?? null;
}

/**
 * Summarizes a game: the cached text of the model if any, otherwise the
 * answer of the coach streamed through `onUpdate`, checked against the
 * facts and cached. The template summary replaces it when Ollama fails or
 * the answer is rejected; it is never cached (decision K4).
 */
export async function summarizeGame(
  request: SummarizeGameRequest,
  deps: ExplainMoveDeps,
): Promise<void> {
  const { gameId, analysis, depth, signal, onUpdate } = request;
  onUpdate({ status: "thinking", text: "", notice: null });

  const model = await chooseModel(deps, signal);
  if (model !== null) {
    const cached = await deps.coachTexts.get(gameId, SUMMARY_PLY, model);
    signal.throwIfAborted();
    if (cached !== undefined) {
      onUpdate({ status: "done", text: cached, notice: null });
      return;
    }
  }

  const keyMoments: KeyMomentFact[] = [];
  for (const move of keyMomentMoves(analysis.moves, request.userColor)) {
    const { facts } = await moveFacts(
      move.index + 1,
      move,
      depth,
      deps,
      signal,
    );
    keyMoments.push(keyMomentFact(move, facts));
  }
  const facts = buildGameFacts({
    analysis,
    userColor: request.userColor,
    result: request.result,
    keyMoments,
  });
  const fallback = (notice: CoachNotice) =>
    onUpdate({ status: "done", text: summaryFallbackText(facts), notice });
  if (model === null) {
    fallback("offline");
    return;
  }

  const outcome = await coachAnswer(
    {
      model,
      messages: summaryMessages(facts),
      allowed: summaryAllowedTokens(facts),
      signal,
      onText: (text) => onUpdate({ status: "streaming", text, notice: null }),
    },
    deps,
  );
  if ("notice" in outcome) {
    fallback(outcome.notice);
    return;
  }
  await deps.coachTexts.put({
    gameId,
    ply: SUMMARY_PLY,
    model,
    text: outcome.answer,
  });
  onUpdate({ status: "done", text: outcome.answer, notice: null });
}
