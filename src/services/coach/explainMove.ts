// Explanation of a move by the coach, docs/COACH.md and docs/UI.md
// decisions K1 to K5: model, cache, facts (with the ignored threat),
// streaming, validation and fallback. The LLM only rephrases the facts.
import { opposite } from "chessops";
import type { ClassifiedMove } from "../../domain/classify.ts";
import {
  buildMoveFacts,
  type MoveFacts,
  type ThreatInput,
} from "../../domain/facts.ts";
import { parsePosition } from "../../domain/position.ts";
import {
  mateFor,
  nullMoveFen,
  playThreat,
  THREAT_RULES,
  threatOutcome,
} from "../../domain/tactics/threat.ts";
import type { EngineLine, PositionEval } from "../../domain/types.ts";
import type { CoachTextsRepo } from "../db/coachTextsRepo.ts";
import type { EvaluationsRepo } from "../db/evaluationsRepo.ts";
import { fallbackText } from "./fallback.ts";
import {
  coachModel,
  type ChatMessage,
  type ChatRequest,
} from "./ollamaClient.ts";
import { coachMessages } from "./prompt.ts";
import {
  allowedTokens,
  completePart,
  type AllowedTokens,
  inventedMove,
  isValidAnswer,
} from "./validate.ts";

/**
 * Mention after a fallback text (decision K4): the coach could not answer,
 * or its answer was rejected.
 */
export type CoachNotice = "offline" | "simplified";

export interface CoachUpdate {
  /** `thinking` until the first piece of text. */
  status: "thinking" | "streaming" | "done";
  text: string;
  notice: CoachNotice | null;
}

/**
 * The answer as shown and cached: without the Markdown emphasis the model
 * may add (`**Cxe5**`), which is not rendered (decision C26).
 */
export function plainAnswer(text: string): string {
  return text.replace(/\*+/g, "").trim();
}

export interface ExplainMoveRequest {
  gameId: string;
  /** Position after the move: 1 for the first move. */
  ply: number;
  move: ClassifiedMove;
  /** Analysis depth: the evaluations of the move are read at it. */
  depth: number;
  /** Abandons the explanation: it then rejects with the abort reason. */
  signal: AbortSignal;
  onUpdate(update: CoachUpdate): void;
}

export interface ExplainMoveDeps {
  listModels(signal?: AbortSignal): Promise<string[]>;
  streamChat(request: ChatRequest): AsyncIterable<string>;
  /** Model saved in the settings, if any. */
  savedModel(): Promise<string | undefined>;
  coachTexts: Pick<CoachTextsRepo, "get" | "put">;
  evaluations: Pick<EvaluationsRepo, "findAtLeast" | "put">;
  /** Engine search of a position, stopped when `signal` aborts. */
  analyse(
    fen: string,
    depth: number,
    signal: AbortSignal,
  ): Promise<PositionEval>;
}

/**
 * Best line of a position at the threat depth, from the evaluation cache
 * or the engine (decision C11). A stopped search is not cached.
 */
async function threatLine(
  fen: string,
  deps: ExplainMoveDeps,
  signal: AbortSignal,
): Promise<EngineLine | undefined> {
  const cached = await deps.evaluations.findAtLeast(fen, THREAT_RULES.depth);
  signal.throwIfAborted();
  if (cached) {
    return cached.lines[0];
  }
  const result = await deps.analyse(fen, THREAT_RULES.depth, signal);
  signal.throwIfAborted();
  await deps.evaluations.put(result);
  return result.lines[0];
}

/**
 * Threat of the opponent still executable after the move, docs/COACH.md
 * §2 and decisions C9, C10; null without any.
 */
export async function findIgnoredThreat(
  move: ClassifiedMove,
  deps: ExplainMoveDeps,
  signal: AbortSignal,
): Promise<ThreatInput | null> {
  const opponent = opposite(move.color);
  const fen = nullMoveFen(move.fenBefore);
  if (fen === null) {
    return null;
  }
  try {
    const pos = parsePosition(fen);
    if (pos.isStalemate()) {
      return null;
    }
  } catch {
    return null;
  }
  const line = await threatLine(fen, deps, signal);
  const threatUci = line?.pv[0];
  if (!line || threatUci === undefined) {
    return null;
  }
  const outcome = threatOutcome(
    fen,
    line.pv,
    mateFor(line.score, opponent),
    opponent,
  );
  if (!outcome) {
    return null;
  }

  // Still executable: the threat is played after the move, and the engine
  // confirms what it wins.
  const afterThreat = playThreat(move.fenAfter, threatUci);
  if (afterThreat === null) {
    return null;
  }
  const pos = parsePosition(afterThreat);
  let pv = [threatUci];
  let mateIn: number | null = pos.isCheckmate() ? 1 : null;
  if (!pos.isCheckmate() && !pos.isStalemate()) {
    const reply = await threatLine(afterThreat, deps, signal);
    const mate = reply ? mateFor(reply.score, opponent) : null;
    pv = [threatUci, ...(reply?.pv ?? [])];
    // The threatening move is one of the moves to mate.
    mateIn = mate === null ? null : mate + 1;
  }
  return threatOutcome(move.fenAfter, pv, mateIn, opponent)
    ? { fen, pv: line.pv, outcome }
    : null;
}

export interface MoveFactsResult {
  facts: MoveFacts;
  /**
   * The position after the move is not over and has no cached evaluation:
   * the facts then lack the reply, the allowed motifs and a real
   * evaluation after the move.
   */
  evalAfterMissing: boolean;
}

/**
 * Facts of a move leading to position `ply`, from the cached evaluations
 * of the analysis at `depth`, with the ignored threat.
 */
export async function moveFacts(
  ply: number,
  move: ClassifiedMove,
  depth: number,
  deps: ExplainMoveDeps,
  signal: AbortSignal,
): Promise<MoveFactsResult> {
  const evalBefore = await deps.evaluations.findAtLeast(move.fenBefore, depth);
  if (!evalBefore) {
    throw new Error(`Missing evaluation of ${move.fenBefore}`);
  }
  const after = parsePosition(move.fenAfter);
  const gameOver = after.isCheckmate() || after.isStalemate();
  const bestLineAfter = gameOver
    ? null
    : ((await deps.evaluations.findAtLeast(move.fenAfter, depth))?.lines[0] ??
      null);
  const threat = await findIgnoredThreat(move, deps, signal);
  signal.throwIfAborted();
  return {
    facts: buildMoveFacts({ ply, move, evalBefore, bestLineAfter, threat }),
    evalAfterMissing: !gameOver && bestLineAfter === null,
  };
}

/** Model of the coach, null when Ollama is offline or has no model. */
export async function chooseModel(
  deps: Pick<ExplainMoveDeps, "savedModel" | "listModels">,
  signal: AbortSignal,
): Promise<string | null> {
  try {
    return coachModel(await deps.savedModel(), await deps.listModels(signal));
  } catch {
    signal.throwIfAborted();
    return null;
  }
}

/** Answer of the coach, or the mention of the fallback replacing it. */
export type CoachOutcome = { answer: string } | { notice: CoachNotice };

export interface CoachAnswerRequest {
  model: string;
  messages: ChatMessage[];
  /** What the answer may cite. */
  allowed: AllowedTokens;
  signal: AbortSignal;
  /** Called with the text streamed so far, Markdown emphasis removed. */
  onText(text: string): void;
}

/**
 * Streams the answer of the coach and checks it against the facts as it
 * comes (decision C23): `simplified` when it is rejected, `offline` when
 * Ollama fails. Rejects when `signal` aborts.
 */
export async function coachAnswer(
  { model, messages, allowed, signal, onText }: CoachAnswerRequest,
  deps: Pick<ExplainMoveDeps, "streamChat">,
): Promise<CoachOutcome> {
  const rejected = new AbortController();
  let text = "";
  try {
    const chunks = deps.streamChat({
      model,
      messages,
      signal: AbortSignal.any([signal, rejected.signal]),
    });
    for await (const chunk of chunks) {
      text += chunk;
      if (inventedMove(completePart(text), allowed) !== null) {
        rejected.abort();
        return { notice: "simplified" };
      }
      if (plainAnswer(text) !== "") {
        onText(plainAnswer(text));
      }
    }
  } catch {
    // Ollama unreachable, or an error of Ollama (unknown model…).
    signal.throwIfAborted();
    return { notice: "offline" };
  }
  const answer = plainAnswer(text);
  return isValidAnswer(answer, allowed) ? { answer } : { notice: "simplified" };
}

/**
 * Explains a move: the cached text of the model if any, otherwise the
 * answer of the coach streamed through `onUpdate`, checked against the
 * facts and cached. The template text replaces it when Ollama fails or the
 * answer is rejected; it is never cached (decision K4).
 */
export async function explainMove(
  request: ExplainMoveRequest,
  deps: ExplainMoveDeps,
): Promise<void> {
  const { gameId, ply, move, signal, onUpdate } = request;
  onUpdate({ status: "thinking", text: "", notice: null });

  const model = await chooseModel(deps, signal);
  if (model !== null) {
    const cached = await deps.coachTexts.get(gameId, ply, model);
    signal.throwIfAborted();
    if (cached !== undefined) {
      onUpdate({ status: "done", text: cached, notice: null });
      return;
    }
  }

  const { facts, evalAfterMissing } = await moveFacts(
    ply,
    move,
    request.depth,
    deps,
    signal,
  );
  const fallback = (notice: CoachNotice) =>
    onUpdate({
      status: "done",
      text: fallbackText(facts, move.classification),
      notice,
    });
  if (model === null) {
    fallback("offline");
    return;
  }
  // Facts without the evaluation after the move would let the coach state
  // one the engine never gave (docs/COACH.md decision C35).
  if (evalAfterMissing) {
    fallback("simplified");
    return;
  }

  const outcome = await coachAnswer(
    {
      model,
      messages: coachMessages(facts, move.classification),
      allowed: allowedTokens(facts),
      signal,
      onText: (text) => onUpdate({ status: "streaming", text, notice: null }),
    },
    deps,
  );
  if ("notice" in outcome) {
    fallback(outcome.notice);
    return;
  }
  await deps.coachTexts.put({ gameId, ply, model, text: outcome.answer });
  onUpdate({ status: "done", text: outcome.answer, notice: null });
}
