import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiGet,
  isAbortError,
  MAX_RATE_LIMIT_RETRIES,
  RATE_LIMIT_WAIT_MS,
  sleep,
} from "./http.ts";

function status(code: number): Response {
  return new Response(code === 200 ? "ok" : null, { status: code });
}

describe("apiGet", () => {
  it("waits 60 s after a 429 then tries again", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(status(429))
      .mockResolvedValueOnce(status(200));
    const wait = vi.fn(() => Promise.resolve());
    const onRateLimited = vi.fn();
    const response = await apiGet("https://x", {
      fetch,
      sleep: wait,
      onRateLimited,
      headers: { Accept: "text/plain" },
    });
    expect(await response.text()).toBe("ok");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledWith("https://x", {
      headers: { Accept: "text/plain" },
      signal: undefined,
    });
    expect(wait).toHaveBeenCalledWith(RATE_LIMIT_WAIT_MS, undefined);
    expect(onRateLimited).toHaveBeenCalledTimes(1);
  });

  it("gives up after 3 retries", async () => {
    const fetch = vi.fn(() => Promise.resolve(status(429)));
    const wait = vi.fn(() => Promise.resolve());
    await expect(apiGet("https://x", { fetch, sleep: wait })).rejects.toEqual(
      new ApiError("rateLimited"),
    );
    expect(fetch).toHaveBeenCalledTimes(MAX_RATE_LIMIT_RETRIES + 1);
    expect(wait).toHaveBeenCalledTimes(MAX_RATE_LIMIT_RETRIES);
  });

  it("maps 404, other statuses and network failures to typed errors", async () => {
    const kindOf = (fetch: typeof globalThis.fetch) =>
      apiGet("https://x", { fetch }).catch((error: ApiError) => error.kind);
    expect(await kindOf(() => Promise.resolve(status(404)))).toBe(
      "userNotFound",
    );
    expect(await kindOf(() => Promise.resolve(status(500)))).toBe("http");
    expect(
      await kindOf(() => Promise.reject(new TypeError("Failed to fetch"))),
    ).toBe("network");
  });

  it("stops on abort, including during the wait", async () => {
    const controller = new AbortController();
    const fetch = vi.fn(() => Promise.resolve(status(429)));
    const pending = apiGet("https://x", {
      fetch,
      signal: controller.signal,
      onRateLimited: () => controller.abort(),
    });
    await expect(pending).rejects.toSatisfy(isAbortError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("sleep", () => {
  it("resolves after the delay and rejects when aborted", async () => {
    vi.useFakeTimers();
    try {
      const done = vi.fn();
      void sleep(1000).then(done);
      await vi.advanceTimersByTimeAsync(999);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toHaveBeenCalled();

      const controller = new AbortController();
      const aborted = sleep(1000, controller.signal);
      controller.abort();
      await expect(aborted).rejects.toSatisfy(isAbortError);
    } finally {
      vi.useRealTimers();
    }
  });
});
