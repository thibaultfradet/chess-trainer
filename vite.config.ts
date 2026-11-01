import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Cross-origin isolation is required by the multithreaded Stockfish build
// (SharedArrayBuffer).
const crossOriginIsolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

// The coach reaches the local Ollama server through `/ollama`.
const ollamaProxy = {
  "/ollama": {
    target: "http://localhost:11434",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/ollama/, ""),
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    headers: crossOriginIsolationHeaders,
    proxy: ollamaProxy,
  },
  preview: {
    headers: crossOriginIsolationHeaders,
    proxy: ollamaProxy,
  },
  test: {
    environment: "node",
  },
});
