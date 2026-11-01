import { afterEach, describe, expect, it, vi } from "vitest";
import {
  coachModel,
  defaultModel,
  listModels,
  OllamaError,
  parseJsonLines,
  streamChat,
} from "./ollamaClient.ts";

/** A byte stream made of the given text chunks. */
function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of iterable) {
    items.push(item);
  }
  return items;
}

const chunk = (content: string, done = false) =>
  JSON.stringify({ message: { role: "assistant", content }, done }) + "\n";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseJsonLines", () => {
  it("parses lines split across chunks", async () => {
    const stream = streamOf(['{"a":1}\n{"b"', ":2}\n\n", '{"c":3}']);
    expect(await collect(parseJsonLines(stream))).toEqual([
      { a: 1 },
      { b: 2 },
      { c: 3 },
    ]);
  });
});

describe("defaultModel", () => {
  it("prefers qwen3:8b when it is installed", () => {
    expect(defaultModel(["gemma3:12b", "qwen3:8b"])).toBe("qwen3:8b");
  });

  it("falls back to the first installed model", () => {
    expect(defaultModel(["gemma3:12b", "mistral-nemo:12b"])).toBe("gemma3:12b");
  });

  it("gives null without any model", () => {
    expect(defaultModel([])).toBeNull();
  });
});

describe("coachModel", () => {
  it("keeps the saved model while it is installed", () => {
    expect(coachModel("gemma3:12b", ["gemma3:12b", "qwen3:8b"])).toBe(
      "gemma3:12b",
    );
  });

  it("falls back to the default model", () => {
    expect(coachModel("llama3.1:8b", ["gemma3:12b", "qwen3:8b"])).toBe(
      "qwen3:8b",
    );
    expect(coachModel(undefined, ["gemma3:12b"])).toBe("gemma3:12b");
    expect(coachModel("qwen3:8b", [])).toBeNull();
  });
});

describe("listModels", () => {
  it("returns the names of the installed models, sorted", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        Response.json({
          models: [{ name: "qwen3:8b" }, { name: "gemma3:12b" }],
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await listModels()).toEqual(["gemma3:12b", "qwen3:8b"]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/ollama/api/tags",
      expect.anything(),
    );
  });

  it("reports Ollama unavailable when the request fails", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.reject(new TypeError("Failed to fetch")),
    );
    await expect(listModels()).rejects.toMatchObject({
      name: "OllamaError",
      kind: "unavailable",
    });
  });
});

describe("streamChat", () => {
  it("posts the chat options and yields the streamed text", async () => {
    const fetchMock = vi.fn<
      (url: string, init: RequestInit) => Promise<Response>
    >(() =>
      Promise.resolve(
        new Response(streamOf([chunk("Bon"), chunk("jour"), chunk("", true)])),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const messages = [{ role: "user" as const, content: "Salut" }];
    expect(await collect(streamChat({ model: "qwen3:8b", messages }))).toEqual([
      "Bon",
      "jour",
    ]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/ollama/api/chat");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      model: "qwen3:8b",
      messages,
      stream: true,
      think: false,
      options: { temperature: 0.3 },
    });
  });

  it("reports an error answered by Ollama", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        Response.json({ error: "model 'x' not found" }, { status: 404 }),
      ),
    );
    const error: unknown = await collect(
      streamChat({ model: "x", messages: [] }),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OllamaError);
    expect(error).toMatchObject({
      kind: "request",
      message: "model 'x' not found",
    });
  });

  it("reports Ollama unavailable on a proxy error without body", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response(null, { status: 500 })),
    );
    await expect(
      collect(streamChat({ model: "qwen3:8b", messages: [] })),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("reports an error streamed by Ollama", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(streamOf([chunk("Bon"), '{"error":"out of memory"}\n'])),
      ),
    );
    await expect(
      collect(streamChat({ model: "qwen3:8b", messages: [] })),
    ).rejects.toMatchObject({ kind: "request", message: "out of memory" });
  });

  it("lets an abort through", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
      init.signal?.aborted
        ? Promise.reject(new DOMException("Aborted", "AbortError"))
        : Promise.resolve(new Response(streamOf([]))),
    );
    await expect(
      collect(
        streamChat({
          model: "qwen3:8b",
          messages: [],
          signal: controller.signal,
        }),
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
