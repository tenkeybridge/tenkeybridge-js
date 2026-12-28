import { TenkeyBridgeApiError } from "./errors.js";

type FetchLike = typeof fetch;

export interface ApiRequestOptions {
  fetchImpl: FetchLike;
  baseUrl: string;
  getToken: () => Promise<string>;
  /** Marks the current access token stale so the retry gets a fresh one.
   * Omit to disable the 401-retry-once behavior (e.g. static access token). */
  invalidate?: (() => void) | undefined;
  method: "GET" | "POST" | "DELETE";
  path: string;
  query?: Record<string, string | number | undefined> | undefined;
  body?: unknown;
}

function buildUrl(baseUrl: string, path: string, query: ApiRequestOptions["query"]): string {
  const url = new URL(`${baseUrl}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function send(opts: ApiRequestOptions, token: string): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  const init: RequestInit = { method: opts.method, headers };
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opts.body);
  }
  return opts.fetchImpl(buildUrl(opts.baseUrl, opts.path, opts.query), init);
}

/**
 * Shared request path for every call the client makes against
 * `/v3/company/...`. On a 401, invalidates the cached access token and
 * retries exactly once with a fresh one (only when `invalidate` is
 * provided — a statically-configured access token has nothing to refresh
 * to, so the retry is skipped and the 401 surfaces as-is).
 */
export async function apiRequest<T>(opts: ApiRequestOptions): Promise<T> {
  let token = await opts.getToken();
  let res = await send(opts, token);

  if (res.status === 401 && opts.invalidate) {
    opts.invalidate();
    token = await opts.getToken();
    res = await send(opts, token);
  }

  if (!res.ok) {
    throw await TenkeyBridgeApiError.fromResponse(res);
  }

  return (await res.json()) as T;
}
