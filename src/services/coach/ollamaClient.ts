// Ollama is reached through the Vite proxy (`/ollama` -> localhost:11434).
const OLLAMA_BASE_URL = "/ollama";

/** Delay after which an unanswered availability check counts as offline. */
const AVAILABILITY_TIMEOUT_MS = 5000;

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
