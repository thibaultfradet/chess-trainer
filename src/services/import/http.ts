// HTTP access to the Chess.com and Lichess public APIs: rate limits (429),
// unknown users (404), network errors and cancellation.

/** Wait after a 429 response before trying again, as both APIs ask. */
export const RATE_LIMIT_WAIT_MS = 60_000;
/** Retries after a 429 response before giving up. */
export const MAX_RATE_LIMIT_RETRIES = 3;

export type ApiErrorKind =
  /** 404: the username does not exist on the platform. */
  | "userNotFound"
  /** Still 429 after every retry. */
  | "rateLimited"
  /** No response (offline, DNS, CORS…). */
  | "network"
  /** Any other unexpected response or body. */
  | "http";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;

  constructor(kind: ApiErrorKind, message: string = kind) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
  }
}

export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>;

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** Waits `ms`, rejecting with an AbortError as soon as `signal` aborts. */
export const sleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

export interface ApiFetchOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Called before each wait following a 429 response. */
  onRateLimited?: () => void;
  fetch?: typeof fetch;
  sleep?: Sleep;
}

/**
 * GET with the API rules: on 429, waits 60 s then tries again (3 times at
 * most). Resolves with a successful response; rejects with an `ApiError`, or
 * an AbortError when `signal` aborts.
 */
export async function apiGet(
  url: string,
  options: ApiFetchOptions = {},
): Promise<Response> {
  const fetchFn = options.fetch ?? fetch;
  const wait = options.sleep ?? sleep;
  for (let attempt = 0; ; attempt += 1) {
    let response: Response;
    try {
      response = await fetchFn(url, {
        headers: options.headers,
        signal: options.signal,
      });
    } catch (error) {
      if (isAbortError(error) || options.signal?.aborted) {
        throw abortError();
      }
      throw new ApiError("network", String(error));
    }
    if (response.ok) {
      return response;
    }
    if (response.status === 429) {
      if (attempt >= MAX_RATE_LIMIT_RETRIES) {
        throw new ApiError("rateLimited");
      }
      options.onRateLimited?.();
      await wait(RATE_LIMIT_WAIT_MS, options.signal);
      continue;
    }
    if (response.status === 404) {
      throw new ApiError("userNotFound");
    }
    throw new ApiError("http", `HTTP ${response.status}`);
  }
}
