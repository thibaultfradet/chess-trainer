import { useEffect, useState } from "react";
import { isOllamaAvailable } from "../services/coach/ollamaClient.ts";

/** Polling period of the Ollama availability check, docs/UI.md §3. */
export const OLLAMA_POLL_INTERVAL_MS = 30_000;

/** Polls Ollama; false until the first successful answer. */
export function useOllamaStatus(): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const result = await isOllamaAvailable();
      if (active) {
        setAvailable(result);
      }
    };
    void check();
    const timer = window.setInterval(
      () => void check(),
      OLLAMA_POLL_INTERVAL_MS,
    );
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return available;
}
