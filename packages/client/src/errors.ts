import type { QboFault, TkbHints } from "./types.js";

export interface ApiErrorOpts {
  status: number;
  code: string;
  detail?: string | undefined;
  element?: string | undefined;
  type?: "ValidationFault" | "SystemFault" | "AuthorizationFault" | undefined;
  fault?: QboFault | undefined;
  tkb?: TkbHints | undefined;
  retryAfter?: string | undefined;
  retryAfterMs?: number | undefined;
}

/**
 * Parse a `Retry-After` header value (RFC 9110: delta-seconds or HTTP-date)
 * into milliseconds from `now`. Returns undefined when absent or invalid;
 * past dates clamp to 0.
 */
export function parseRetryAfter(value: string | null | undefined, now: number = Date.now()): number | undefined {
  if (value === null || value === undefined) return undefined;
  const v = value.trim();
  if (v === "") return undefined;
  if (/^\d+$/.test(v)) return Number(v) * 1000;
  // Only IMF-fixdate / RFC 850 / asctime shapes (weekday-led); Date.parse is too lenient.
  if (!/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,? /i.test(v)) return undefined;
  const at = Date.parse(v);
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, at - now);
}

/**
 * Thrown for every non-2xx response from the TenkeyBridge REST surface
 * (`/v3/company/...`). The gateway always responds with a QBO-compatible
 * fault body on error (see apps/gateway/src/rest/faults.ts) — this class
 * unpacks that body so callers can branch on `code` / `status` without
 * re-parsing JSON themselves.
 */
export class TenkeyBridgeApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string | undefined;
  readonly element: string | undefined;
  readonly type: "ValidationFault" | "SystemFault" | "AuthorizationFault" | undefined;
  readonly fault: QboFault | undefined;
  readonly tkb: TkbHints | undefined;
  /** Raw `Retry-After` response header, if the gateway sent one (429s). */
  readonly retryAfter: string | undefined;
  /** `Retry-After` in milliseconds (delta-seconds or HTTP-date); undefined if absent/invalid. */
  readonly retryAfterMs: number | undefined;

  constructor(message: string, opts: ApiErrorOpts) {
    super(message);
    this.name = "TenkeyBridgeApiError";
    this.status = opts.status;
    this.code = opts.code;
    this.detail = opts.detail;
    this.element = opts.element;
    this.type = opts.type;
    this.fault = opts.fault;
    this.tkb = opts.tkb;
    this.retryAfter = opts.retryAfter;
    this.retryAfterMs = opts.retryAfterMs;
  }

  /**
   * True only when the gateway definitely did NOT apply the request, so
   * re-sending it (after fixing it, for 4xx) cannot double-apply a write:
   * 400/401/402/403/429, 503 AGENT_OFFLINE (the gateway raises it only
   * before dispatch — a request lost mid-flight is 504 AGENT_TIMEOUT), and
   * 502 QB_COMPANY_FILE_UNAVAILABLE, 422 REQUESTID_BODY_MISMATCH.
   * 409 REQUEST_IN_FLIGHT and 502 REQUEST_OUTCOME_UNKNOWN are false: the
   * ORIGINAL request with that requestid may apply; resend with the same
   * requestid (never a new one) and the gateway reconciles.
   * False means "unknown" (504 timeouts, other 503s, other 502/5xx) — the write may have
   * landed; reconcile by querying before retrying. This is not advice to
   * retry: a 400 needs a corrected request.
   */
  get definitelyNotApplied(): boolean {
    switch (this.status) {
      case 400:
      case 401:
      case 402:
      case 403:
      case 429:
        return true;
      case 422:
        // REQUESTID_BODY_MISMATCH: refused before anything ran.
        return this.code === "REQUESTID_BODY_MISMATCH";
      case 502:
        return this.message.includes("QB_COMPANY_FILE_UNAVAILABLE");
      case 503:
        return this.code === "AGENT_OFFLINE";
      default:
        return false;
    }
  }

  /**
   * Build a TenkeyBridgeApiError from a fetch Response. Tolerates bodies that
   * aren't valid QBO fault JSON (or aren't JSON at all) — network
   * intermediaries (proxies, load balancers) can return plain-text or HTML
   * error pages that never reach the gateway's own error handling.
   */
  static async fromResponse(res: Response): Promise<TenkeyBridgeApiError> {
    const retryAfter = res.headers.get("retry-after");
    let fault: QboFault | undefined;
    try {
      const body: unknown = await res.json();
      if (
        body &&
        typeof body === "object" &&
        "Fault" in body &&
        body.Fault &&
        typeof body.Fault === "object" &&
        Array.isArray((body.Fault as { Error?: unknown }).Error)
      ) {
        fault = body as QboFault;
      }
    } catch {
      // Non-JSON body — fall through with fault left undefined.
    }

    const firstError = fault?.Fault.Error[0];
    const code = firstError?.code ?? "UNKNOWN";
    const message = firstError
      ? firstError.Detail && firstError.Detail !== firstError.Message
        ? `${firstError.Message} ${firstError.Detail}`
        : firstError.Message
      : `TenkeyBridge API request failed with status ${res.status}`;

    const Ctor =
      code === SCOPE_DENIED_CODE ? ScopeDeniedError : code === IP_NOT_ALLOWED_CODE ? IpNotAllowedError : TenkeyBridgeApiError;
    return new Ctor(message, {
      status: res.status,
      code,
      detail: firstError?.Detail,
      element: firstError?.element,
      type: fault?.Fault.type,
      fault,
      tkb: fault?.tkb,
      retryAfter: retryAfter ?? undefined,
      retryAfterMs: parseRetryAfter(retryAfter),
    });
  }
}

/** `tkb.code` / fault `code` of a restricted-key refusal (TenkeyBridge extension). */
export const SCOPE_DENIED_CODE = "SCOPE_DENIED";

/**
 * 403 SCOPE_DENIED: the OAuth app (or the app on this company) is restricted
 * and the call is outside what it may do. The gateway refused it before
 * anything reached QuickBooks, so it is always safe to say nothing was
 * applied, and the library never retries it. Widening access is the fix:
 * an organization admin edits the app's Access in the portal.
 */
export class ScopeDeniedError extends TenkeyBridgeApiError {
  constructor(message: string, opts: ApiErrorOpts) {
    super(message, opts);
    this.name = "ScopeDeniedError";
  }

  /** Always true: refused before dispatch. */
  override get definitelyNotApplied(): boolean {
    return true;
  }
}

/** Fault `code` / OAuth `tkb_code` of an IP allow-list refusal (TenkeyBridge extension). */
export const IP_NOT_ALLOWED_CODE = "IP_NOT_ALLOWED";

/**
 * 403 IP_NOT_ALLOWED (API call) or the token endpoint's `unauthorized_client`
 * with `tkb_code: "IP_NOT_ALLOWED"` (code exchange or refresh): the OAuth app
 * has an allow-list of IP addresses and this caller is not on it. The gateway
 * refused it before anything reached QuickBooks and before the refresh token
 * was used, so `definitelyNotApplied` is always true, the library never
 * retries it, and re-authorizing does not help. Fix the app's allowed IP
 * addresses in the portal, or call from an address on the list.
 */
export class IpNotAllowedError extends TenkeyBridgeApiError {
  constructor(message: string, opts: ApiErrorOpts) {
    super(message, opts);
    this.name = "IpNotAllowedError";
  }

  /** Always true: refused before dispatch. */
  override get definitelyNotApplied(): boolean {
    return true;
  }
}

interface OAuthErrorOpts {
  status: number;
  error: string;
  errorDescription?: string | undefined;
  tkbCode?: string | undefined;
}

/**
 * Thrown for every non-2xx response from the OAuth2 surface (`/oauth2/v1/*`).
 * OAuth errors use the RFC 6749 `{ error, error_description }` envelope, not
 * the QBO fault shape — see apps/gateway/src/oauth/routes.ts.
 */
export class TenkeyBridgeOAuthError extends Error {
  readonly status: number;
  readonly error: string;
  readonly errorDescription: string | undefined;
  /** TenkeyBridge extension code (`tkb_code`) when the gateway sent one, e.g. `IP_NOT_ALLOWED`. */
  readonly tkbCode: string | undefined;

  constructor(message: string, opts: OAuthErrorOpts) {
    super(message);
    this.name = "TenkeyBridgeOAuthError";
    this.status = opts.status;
    this.error = opts.error;
    this.errorDescription = opts.errorDescription;
    this.tkbCode = opts.tkbCode;
  }

  /** This refusal as the typed `IpNotAllowedError`, or undefined when it is some other OAuth error. */
  toIpNotAllowed(): IpNotAllowedError | undefined {
    if (this.tkbCode !== IP_NOT_ALLOWED_CODE) return undefined;
    return new IpNotAllowedError(this.message, {
      status: this.status,
      code: IP_NOT_ALLOWED_CODE,
      detail: this.errorDescription,
    });
  }

  static async fromResponse(res: Response): Promise<TenkeyBridgeOAuthError> {
    let error = "unknown_error";
    let errorDescription: string | undefined;
    let tkbCode: string | undefined;
    try {
      const body: unknown = await res.json();
      if (body && typeof body === "object") {
        const b = body as { error?: unknown; error_description?: unknown; tkb_code?: unknown };
        if (typeof b.error === "string") error = b.error;
        if (typeof b.error_description === "string") errorDescription = b.error_description;
        if (typeof b.tkb_code === "string") tkbCode = b.tkb_code;
      }
    } catch {
      // Non-JSON body — fall through with the generic error code above.
    }
    return new TenkeyBridgeOAuthError(errorDescription ?? error, {
      status: res.status,
      error,
      errorDescription,
      tkbCode,
    });
  }
}
