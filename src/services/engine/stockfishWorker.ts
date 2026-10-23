// Loads the Stockfish build copied into public/stockfish/ by
// scripts/copy-stockfish.mjs. The engine script is itself a classic Web
// Worker speaking UCI over postMessage; it loads the .wasm file sitting next
// to it and spawns its search threads as nested workers.
import { buildVersion } from "stockfish/package.json";
import type { ConnectEngine } from "./EngineClient.ts";

/** URL of the full NNUE multithreaded build. */
export const STOCKFISH_URL = `${import.meta.env.BASE_URL}stockfish/stockfish-${buildVersion}.js`;

export const connectStockfish: ConnectEngine = ({ onLine, onError }) => {
  const worker = new Worker(STOCKFISH_URL);
  worker.onmessage = (event: MessageEvent<unknown>) => {
    // Only strings are UCI output; the engine may post download progress
    // objects when asked to, which this client never does.
    if (typeof event.data === "string") {
      for (const line of event.data.split("\n")) {
        if (line.trim() !== "") {
          onLine(line);
        }
      }
    }
  };
  worker.onerror = (event: ErrorEvent) => {
    event.preventDefault();
    onError(new Error(event.message || "Stockfish worker error"));
  };
  return {
    send: (command) => worker.postMessage(command),
    terminate: () => worker.terminate(),
  };
};
