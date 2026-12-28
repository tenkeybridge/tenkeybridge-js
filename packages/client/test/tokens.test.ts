import { describe, it, expect, vi } from "vitest";
import { OAuthClient } from "../src/oauth.js";
import { TokenManager } from "../src/tokens.js";
import type { TokenSet } from "../src/types.js";
import { createFakeFetch, jsonResponse } from "./helpers/fakeFetch.js";

function makeTokenSet(overrides: Partial<TokenSet> = {}): TokenSet {
  return {
    accessToken: "access-1",
    refreshToken: "refresh-1",
    tokenType: "bearer",
    expiresAt: Date.now() + 3600_000,
    refreshTokenExpiresAt: Date.now() + 8_640_000_000,
    ...overrides,
  };
}

function tokenResponseBody(access: string, refresh: string) {
  return {
    token_type: "bearer" as const,
    access_token: access,
    refresh_token: refresh,
    expires_in: 3600,
    x_refresh_token_expires_in: 8_640_000,
  };
}

describe("TokenManager", () => {
  it("returns the cached access token before expiry without refreshing", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const manager = new TokenManager({ oauth, tokens: makeTokenSet({ accessToken: "still-valid" }) });

    const token = await manager.getAccessToken();

    expect(token).toBe("still-valid");
    expect(fake.requests).toHaveLength(0);
  });

  it("refreshes once the token is within the skew window of expiry", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const manager = new TokenManager({
      oauth,
      tokens: makeTokenSet({ expiresAt: Date.now() + 1_000, refreshToken: "refresh-1" }),
      refreshSkewMs: 60_000,
    });
    fake.queue(jsonResponse(200, tokenResponseBody("fresh-access", "fresh-refresh")));

    const token = await manager.getAccessToken();

    expect(token).toBe("fresh-access");
    expect(fake.requests).toHaveLength(1);
    const body = new URLSearchParams(fake.requests[0]!.body);
    expect(body.get("refresh_token")).toBe("refresh-1");
  });

  it("single-flights concurrent getAccessToken calls into exactly one refresh request", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const manager = new TokenManager({
      oauth,
      tokens: makeTokenSet({ expiresAt: Date.now() - 1 }),
    });
    fake.queue(jsonResponse(200, tokenResponseBody("a", "r")));

    const [t1, t2] = await Promise.all([manager.getAccessToken(), manager.getAccessToken()]);

    expect(t1).toBe("a");
    expect(t2).toBe("a");
    expect(fake.requests).toHaveLength(1);
  });

  it("recovers from invalid_grant by retrying with the previous refresh token (rotation grace)", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const manager = new TokenManager({
      oauth,
      tokens: makeTokenSet({ expiresAt: Date.now() - 1, refreshToken: "current-refresh" }),
    });

    // previousRefreshToken is only populated after a successful refresh, so
    // exercise two cycles: cycle 1 rotates current-refresh -> refresh-B
    // successfully (this is what populates previousRefreshToken); cycle 2's
    // attempt with refresh-B fails with invalid_grant (e.g. a sibling
    // process already rotated it), and the manager retries once with the
    // token cycle 1 consumed (current-refresh) — leaning on the gateway's
    // rotation-grace window.
    fake.queue(jsonResponse(200, tokenResponseBody("access-B", "refresh-B")));
    const first = await manager.getAccessToken();
    expect(first).toBe("access-B");

    manager.invalidate();
    fake.queue(jsonResponse(400, { error: "invalid_grant", error_description: "rotated" }));
    fake.queue(jsonResponse(200, tokenResponseBody("access-C", "refresh-C")));

    const second = await manager.getAccessToken();
    expect(second).toBe("access-C");

    expect(fake.requests).toHaveLength(3);
    expect(new URLSearchParams(fake.requests[1]!.body).get("refresh_token")).toBe("refresh-B");
    // The grace retry uses the previously-consumed token (current-refresh).
    expect(new URLSearchParams(fake.requests[2]!.body).get("refresh_token")).toBe("current-refresh");
  });

  it("throws when the grace retry also fails", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const manager = new TokenManager({
      oauth,
      tokens: makeTokenSet({ expiresAt: Date.now() - 1, refreshToken: "current-refresh" }),
    });
    fake.queue(jsonResponse(200, tokenResponseBody("access-B", "refresh-B")));
    await manager.getAccessToken();

    manager.invalidate();
    fake.queue(jsonResponse(400, { error: "invalid_grant" }));
    fake.queue(jsonResponse(400, { error: "invalid_grant" }));

    await expect(manager.getAccessToken()).rejects.toMatchObject({ error: "invalid_grant" });
  });

  it("calls onTokensRefreshed with the new TokenSet after a successful refresh", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const onTokensRefreshed = vi.fn();
    const manager = new TokenManager({
      oauth,
      tokens: makeTokenSet({ expiresAt: Date.now() - 1 }),
      onTokensRefreshed,
    });
    fake.queue(jsonResponse(200, tokenResponseBody("access-new", "refresh-new")));

    await manager.getAccessToken();

    expect(onTokensRefreshed).toHaveBeenCalledTimes(1);
    expect(onTokensRefreshed).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: "access-new", refreshToken: "refresh-new" }),
    );
  });

  it("propagates errors thrown by onTokensRefreshed", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const manager = new TokenManager({
      oauth,
      tokens: makeTokenSet({ expiresAt: Date.now() - 1 }),
      onTokensRefreshed: () => {
        throw new Error("persistence failed");
      },
    });
    fake.queue(jsonResponse(200, tokenResponseBody("access-new", "refresh-new")));

    await expect(manager.getAccessToken()).rejects.toThrow("persistence failed");
  });

  it("invalidate() forces a refresh on the next call", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const manager = new TokenManager({ oauth, tokens: makeTokenSet({ accessToken: "still-valid" }) });

    manager.invalidate();
    fake.queue(jsonResponse(200, tokenResponseBody("after-invalidate", "r2")));
    const token = await manager.getAccessToken();

    expect(token).toBe("after-invalidate");
    expect(fake.requests).toHaveLength(1);
  });

  it("accepts a bare { refreshToken } as initial tokens", async () => {
    const fake = createFakeFetch();
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
    const manager = new TokenManager({ oauth, tokens: { refreshToken: "seed-refresh" } });
    expect(manager.getTokens()).toBeUndefined();

    fake.queue(jsonResponse(200, tokenResponseBody("a", "r")));
    const token = await manager.getAccessToken();

    expect(token).toBe("a");
    expect(new URLSearchParams(fake.requests[0]!.body).get("refresh_token")).toBe("seed-refresh");
  });
});
