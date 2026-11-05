// Ollama is reached through the Vite proxy (`/ollama` -> localhost:11434).
const OLLAMA_BASE_URL = "/ollama";

/** Delay after which an unanswered availability check counts as offline. */
const AVAILABILITY_TIMEOUT_MS = 5000;

/** Sampling temperature of the coach, docs/COACH.md §3. */
export const COACH_TEMPERATURE = 0.3;

/** Recommended model of the coach, docs/COACH.md §6. */
export const RECOMMENDED_MODEL = "qwen3:8b";

/**
 * Default model of the coach: the recommended one if it is installed,
 * otherwise the first installed model; null without any.
 */
export function defaultModel(installed: readonly string[]): string | null {
  return installed.includes(RECOMMENDED_MODEL)
    ? RECOMMENDED_MODEL
    : (installed[0] ?? null);
}

/**
 * Model used by the coach: the saved one while it is installed, otherwise
 * the default model (docs/UI.md decision K7).
 */
export function coachModel(
  saved: string | undefined,
  installed: readonly string[],
): string | null {
  return saved !== undefined && installed.includes(saved)
    ? saved
    : defaultModel(installed);
}

/** True when Ollama answers `GET /api/tags` with a success status. */
export async function isOllamaAvailable(): Promise<boolean> {
  try {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
      signal: AbortSignal.timeout(AVAILABILITY_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Failure of an Ollama request. `unavailable`: Ollama could not be reached
 * (network error, or an error of the proxy rather than of Ollama);
 * `request`: Ollama answered with an error (unknown model…).
 */
export class OllamaError extends Error {
  readonly kind: "unavailable" | "request";

  constructor(kind: "unavailable" | "request", message: string) {
    super(message);
    this.name = "OllamaError";
    this.kind = kind;
  }
}

/** Error message of an Ollama answer, `{"error": "…"}`, if it is one. */
function ollamaErrorMessage(value: unknown): string | undefined {
  if (typeof value === "object" && value !== null && "error" in value) {
    const { error } = value as { error: unknown };
    return typeof error === "string" ? error : JSON.stringify(error);
  }
  return undefined;
}

/**
 * Sends a request to Ollama. Rejects with an `OllamaError` on failure, or
 * with the `AbortError` of `init.signal`.
 */
async function request(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${OLLAMA_BASE_URL}${path}`, init);
  } catch (error) {
    if (init.signal?.aborted) {
      throw error;
    }
    throw new OllamaError(
      "unavailable",
      error instanceof Error ? error.message : String(error),
    );
  }
  if (response.ok) {
    return response;
  }
  // Ollama describes its errors in JSON; the proxy answers without a body
  // when Ollama is down.
  let message: string | undefined;
  try {
    message = ollamaErrorMessage(await response.json());
  } catch {
    message = undefined;
  }
  throw message === undefined
    ? new OllamaError("unavailable", `HTTP ${response.status}`)
    : new OllamaError("request", message);
}

/**
 * Names of the installed models (`GET /api/tags`), in alphabetical order
 * (docs/UI.md decision K6).
 */
export async function listModels(signal?: AbortSignal): Promise<string[]> {
  const timeout = AbortSignal.timeout(AVAILABILITY_TIMEOUT_MS);
  const response = await request("/api/tags", {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  const body = (await response.json()) as { models?: { name: string }[] };
  return (body.models ?? [])
    .map((model) => model.name)
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Parses a stream of JSON lines (NDJSON), as Ollama streams its answers.
 * A line may be split across chunks; blank lines are skipped.
 */
export async function* parseJsonLines(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<unknown> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.trim() !== "") {
          yield JSON.parse(line);
        }
      }
    }
    buffer += decoder.decode();
    if (buffer.trim() !== "") {
      yield JSON.parse(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  /** Stops the generation; the stream then rejects with an `AbortError`. */
  signal?: AbortSignal;
}

interface ChatChunk {
  message?: { content?: string };
  done?: boolean;
}

/**
 * Streams a chat answer (`POST /api/chat`, docs/COACH.md §3): yields the
 * pieces of text as Ollama produces them. Temperature 0.3, and no
 * reasoning for the thinking models (`think: false`).
 */
export async function* streamChat({
  model,
  messages,
  signal,
}: ChatRequest): AsyncGenerator<string> {
  const response = await request("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      think: false,
      options: { temperature: COACH_TEMPERATURE },
    }),
    signal,
  });
  if (!response.body) {
    throw new OllamaError("request", "Empty answer");
  }
  for await (const chunk of parseJsonLines(response.body)) {
    const error = ollamaErrorMessage(chunk);
    if (error !== undefined) {
      throw new OllamaError("request", error);
    }
    const { message, done } = chunk as ChatChunk;
    if (message?.content) {
      yield message.content;
    }
    if (done) {
      return;
    }
  }
}
