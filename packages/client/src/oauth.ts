import { TenkeyBridgeOAuthError } from "./errors.js";
import type { TokenSet } from "./types.js";

export const DEFAULT_BASE_URL = "https://api.tenkeybridge.com";
const DEFAULT_SCOPE = "com.intuit.quickbooks.accounting";

type FetchLike = typeof fetch;

export interface OAuthClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri?: string | undefined;
  /** Default realm for `authorizeUrl()`; a per-call `realmId` wins. */
  realmId?: string | undefined;
  baseUrl?: string | undefined;
  fetch?: FetchLike | undefined;
}

export interface AuthorizeUrlOptions {
  state: string;
  /** The TenkeyBridge company (realm) being connected. Required by the gateway's authorize step. */
  realmId?: string | undefined;
  redirectUri?: string | undefined;
  scope?: string | undefined;
}

export interface ExchangeCodeOptions {
  code: string;
  redirectUri?: string | undefined;
}

interface TokenResponseBody {
  token_type: "bearer";
  access_token: string;
  refresh_token: string;
  expires_in: number;
  x_refresh_token_expires_in: number;
  realmId?: string;
}

/**
 * Thin wrapper around TenkeyBridge's OAuth2 code-flow clone
 * (`/oauth2/v1/*`, mounted on the same base URL as the REST API — see
 * apps/gateway/src/oauth/routes.ts). No token persistence here; pair with
 * `TokenManager` for automatic refresh.
 */
export class OAuthClient {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly redirectUri: string | undefined;
  private readonly realmId: string | undefined;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(opts: OAuthClientOptions) {
    this.clientId = opts.clientId;
    this.clientSecret = opts.clientSecret;
    this.redirectUri = opts.redirectUri;
    this.realmId = opts.realmId;
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = opts.fetch ?? globalThis.fetch;
  }

  /** Build the `GET /oauth2/v1/authorize` URL to redirect a user to. */
  authorizeUrl(opts: AuthorizeUrlOptions): string {
    const redirectUri = opts.redirectUri ?? this.redirectUri;
    if (!redirectUri) {
      throw new Error(
        "OAuthClient.authorizeUrl: no redirectUri provided (pass one to authorizeUrl(), or set it in the OAuthClient constructor).",
      );
    }
    const url = new URL(`${this.baseUrl}/oauth2/v1/authorize`);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", this.clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", opts.state);
    url.searchParams.set("scope", opts.scope ?? DEFAULT_SCOPE);
    const realmId = opts.realmId ?? this.realmId;
    if (realmId) url.searchParams.set("realm_id", realmId);
    return url.toString();
  }

  /** Exchange an authorization code for a token set (`grant_type=authorization_code`). */
  async exchangeCode(opts: ExchangeCodeOptions): Promise<TokenSet> {
    const redirectUri = opts.redirectUri ?? this.redirectUri;
    if (!redirectUri) {
      throw new Error(
        "OAuthClient.exchangeCode: no redirectUri provided (pass one to exchangeCode(), or set it in the OAuthClient constructor).",
      );
    }
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code: opts.code,
      redirect_uri: redirectUri,
    });
    return this.postTokens(body);
  }

  /** Refresh a token set (`grant_type=refresh_token`). */
  async refresh(refreshToken: string): Promise<TokenSet> {
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    });
    return this.postTokens(body);
  }

  /** Revoke a token (access or refresh). Always resolves on 200, per RFC 7009. */
  async revoke(token: string): Promise<void> {
    const res = await this.fetchImpl(`${this.baseUrl}/oauth2/v1/revoke`, {
      method: "POST",
      headers: {
        Authorization: this.basicAuthHeader(),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ token }),
    });
    if (!res.ok) {
      throw await TenkeyBridgeOAuthError.fromResponse(res);
    }
  }

  private async postTokens(body: URLSearchParams): Promise<TokenSet> {
    const receivedAt = Date.now();
    const res = await this.fetchImpl(`${this.baseUrl}/oauth2/v1/tokens`, {
      method: "POST",
      headers: {
        Authorization: this.basicAuthHeader(),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (!res.ok) {
      const err = await TenkeyBridgeOAuthError.fromResponse(res);
      throw err.toIpNotAllowed() ?? err;
    }
    const json = (await res.json()) as TokenResponseBody;
    const tokens: TokenSet = {
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      tokenType: "bearer",
      expiresAt: receivedAt + json.expires_in * 1000,
      refreshTokenExpiresAt: receivedAt + json.x_refresh_token_expires_in * 1000,
      ...(json.realmId !== undefined ? { realmId: json.realmId, companyId: json.realmId } : {}),
    };
    return tokens;
  }

  private basicAuthHeader(): string {
    return `Basic ${btoa(`${this.clientId}:${this.clientSecret}`)}`;
  }
}
