export interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}

function stringifyBody(body: BodyInit | null | undefined): string | undefined {
  if (body === undefined || body === null) return undefined;
  if (typeof body === "string") return body;
  if (body instanceof URLSearchParams) return body.toString();
  return String(body);
}

/**
 * A queue-driven fake `fetch`. Push Response objects with `queue()`, then
 * call `fn` in place of the real fetch — each call shifts the next queued
 * Response and records the request for later assertions.
 */
export function createFakeFetch() {
  const requests: RecordedRequest[] = [];
  const responses: Response[] = [];

  const fn = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input.toString();
    const headers: Record<string, string> = {};
    if (init?.headers) {
      const h = new Headers(init.headers);
      h.forEach((value, key) => {
        headers[key] = value;
      });
    }
    requests.push({
      url,
      method: init?.method ?? "GET",
      headers,
      body: stringifyBody(init?.body),
    });
    const res = responses.shift();
    if (!res) {
      throw new Error(`fakeFetch: no queued response for ${init?.method ?? "GET"} ${url}`);
    }
    return res;
  }) as typeof fetch;

  return {
    fetch: fn,
    requests,
    queue(res: Response): void {
      responses.push(res);
    },
  };
}

export function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export function emptyResponse(status: number): Response {
  return new Response(null, { status });
}
