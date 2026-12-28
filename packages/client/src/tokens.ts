import { TenkeyBridgeOAuthError } from "./errors.js";
import type { OAuthClient } from "./oauth.js";
import type { TokenSet } from "./types.js";

export interface TokenManagerOptions {
  oauth: OAuthClient;
  tokens: TokenSet | { refreshToken: string };
  /** How far ahead of `expiresAt` to treat the access token as stale. Default 60s. */
  refreshSkewMs?: number | undefined;
  /** Called after every successful refresh, with the new token set. Persistence
   * failures here are rethrown — a refresh you can't persist should be loud. */
  onTokensRefreshed?: ((tokens: TokenSet) => void | Promise<void>) | undefined;
}

function isFullTokenSet(tokens: TokenSet | { refreshToken: string }): tokens is TokenSet {
  return "accessToken" in tokens;
}

/**
 * Wraps an `OAuthClient` with automatic, single-flight access-token refresh.
 *
 * Refresh-token rotation grace (gateway `rotateRefreshToken`): every refresh
 * rotates the refresh token, but the previous one stays valid for a short
 * grace window (~5 minutes). If a refresh is rejected with `invalid_grant`
 * and we still have the previously-consumed refresh token on hand, we retry
 * once with it — this recovers from races where two processes shared one
 * stored refresh token and both tried to use it.
 */
export class TokenManager {
  private readonly oauth: OAuthClient;
  private readonly refreshSkewMs: number;
  private readonly onTokensRefreshed: ((tokens: TokenSet) => void | Promise<void>) | undefined;

  private tokens: TokenSet | undefined;
  private currentRefreshToken: string;
  private previousRefreshToken: string | undefined;
  private inFlightRefresh: Promise<string> | undefined;

  constructor(opts: TokenManagerOptions) {
    this.oauth = opts.oauth;
    this.refreshSkewMs = opts.refreshSkewMs ?? 60_000;
    this.onTokensRefreshed = opts.onTokensRefreshed;
    this.tokens = isFullTokenSet(opts.tokens) ? opts.tokens : undefined;
    this.currentRefreshToken = opts.tokens.refreshToken;
  }

  /** Returns a currently-valid access token, refreshing first if needed. */
  async getAccessToken(): Promise<string> {
    if (this.tokens && this.tokens.expiresAt - this.refreshSkewMs > Date.now()) {
      return this.tokens.accessToken;
    }
    return this.refresh();
  }

  /** Marks the current access token as expired, forcing a refresh on next call. */
  invalidate(): void {
    if (this.tokens) {
      this.tokens = { ...this.tokens, expiresAt: 0 };
    }
  }

  getTokens(): TokenSet | undefined {
    return this.tokens;
  }

  /** Single-flight: concurrent callers share one in-flight refresh. */
  private async refresh(): Promise<string> {
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }
    this.inFlightRefresh = this.doRefresh();
    try {
      return await this.inFlightRefresh;
    } finally {
      this.inFlightRefresh = undefined;
    }
  }

  private async doRefresh(): Promise<string> {
    const tokenToUse = this.currentRefreshToken;
    try {
      const tokens = await this.oauth.refresh(tokenToUse);
      await this.applyRefreshed(tokenToUse, tokens);
      return tokens.accessToken;
    } catch (err) {
      if (
        err instanceof TenkeyBridgeOAuthError &&
        err.error === "invalid_grant" &&
        this.previousRefreshToken !== undefined &&
        this.previousRefreshToken !== tokenToUse
      ) {
        const graceToken = this.previousRefreshToken;
        const tokens = await this.oauth.refresh(graceToken);
        await this.applyRefreshed(graceToken, tokens);
        return tokens.accessToken;
      }
      throw err;
    }
  }

  private async applyRefreshed(consumedToken: string, tokens: TokenSet): Promise<void> {
    this.previousRefreshToken = consumedToken;
    this.tokens = tokens;
    this.currentRefreshToken = tokens.refreshToken;
    if (this.onTokensRefreshed) {
      await this.onTokensRefreshed(tokens);
    }
  }
}
