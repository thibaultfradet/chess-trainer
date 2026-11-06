import { useEffect, useState } from "react";
import { listModels } from "../services/coach/ollamaClient.ts";
import { OLLAMA_POLL_INTERVAL_MS } from "./useOllamaStatus.ts";

export interface OllamaModels {
  online: boolean;
  /** Installed models, in alphabetical order; empty when offline. */
  models: string[];
}

/**
 * Polls the models installed in Ollama (docs/UI.md decision K8); undefined
 * until the first answer.
 */
export function useOllamaModels(): OllamaModels | undefined {
  const [state, setState] = useState<OllamaModels>();

  useEffect(() => {
    let active = true;
    const check = async () => {
      let result: OllamaModels;
      try {
        result = { online: true, models: await listModels() };
      } catch {
        result = { online: false, models: [] };
      }
      if (active) {
        setState(result);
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

  return state;
}
