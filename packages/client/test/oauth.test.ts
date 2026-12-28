import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { OAuthClient } from "../src/oauth.js";
import { TenkeyBridgeOAuthError } from "../src/errors.js";
import { createFakeFetch, jsonResponse } from "./helpers/fakeFetch.js";

describe("OAuthClient", () => {
  describe("authorizeUrl", () => {
    it("builds the authorize URL with encoded parameters", () => {
      const client = new OAuthClient({ clientId: "client-1", clientSecret: "secret-1" });
      const url = client.authorizeUrl({
        state: "state with spaces",
        redirectUri: "https://example.com/callback?x=1",
      });
      const parsed = new URL(url);
      expect(parsed.origin + parsed.pathname).toBe("https://api.tenkeybridge.com/oauth2/v1/authorize");
      expect(parsed.searchParams.get("response_type")).toBe("code");
      expect(parsed.searchParams.get("client_id")).toBe("client-1");
      expect(parsed.searchParams.get("redirect_uri")).toBe("https://example.com/callback?x=1");
      expect(parsed.searchParams.get("state")).toBe("state with spaces");
      expect(parsed.searchParams.get("scope")).toBe("com.intuit.quickbooks.accounting");
    });

    it("uses a custom scope and constructor-level redirectUri", () => {
      const client = new OAuthClient({
        clientId: "client-1",
        clientSecret: "secret-1",
        redirectUri: "https://example.com/callback",
      });
      const url = client.authorizeUrl({ state: "s", scope: "custom.scope" });
      const parsed = new URL(url);
      expect(parsed.searchParams.get("redirect_uri")).toBe("https://example.com/callback");
      expect(parsed.searchParams.get("scope")).toBe("custom.scope");
    });

    it("sets realm_id from authorizeUrl() or the constructor (per-call wins)", () => {
      const client = new OAuthClient({
        clientId: "client-1",
        clientSecret: "secret-1",
        redirectUri: "https://example.com/callback",
        realmId: "1111",
      });
      expect(new URL(client.authorizeUrl({ state: "s" })).searchParams.get("realm_id")).toBe("1111");
      expect(new URL(client.authorizeUrl({ state: "s", realmId: "2222" })).searchParams.get("realm_id")).toBe("2222");
      const bare = new OAuthClient({ clientId: "c", clientSecret: "s", redirectUri: "https://example.com/cb" });
      expect(new URL(bare.authorizeUrl({ state: "s" })).searchParams.has("realm_id")).toBe(false);
    });

    it("throws when no redirectUri is available", () => {
      const client = new OAuthClient({ clientId: "client-1", clientSecret: "secret-1" });
      expect(() => client.authorizeUrl({ state: "s" })).toThrow(/redirectUri/);
    });
  });

  describe("exchangeCode", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-07-29T00:00:00.000Z"));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("sends Basic auth + form body, and parses the TokenSet incl. realmId", async () => {
      const fake = createFakeFetch();
      const client = new OAuthClient({
        clientId: "client-1",
        clientSecret: "secret-1",
        redirectUri: "https://example.com/callback",
        fetch: fake.fetch,
      });
      fake.queue(
        jsonResponse(200, {
          token_type: "bearer",
          access_token: "access-tok",
          refresh_token: "refresh-tok",
          expires_in: 3600,
          x_refresh_token_expires_in: 8640000,
          realmId: "123145",
        }),
      );

      const tokens = await client.exchangeCode({ code: "auth-code" });

      expect(fake.requests).toHaveLength(1);
      const req = fake.requests[0]!;
      expect(req.method).toBe("POST");
      expect(req.url).toBe("https://api.tenkeybridge.com/oauth2/v1/tokens");
      expect(req.headers["content-type"]).toBe("application/x-www-form-urlencoded");
      expect(req.headers.authorization).toBe(`Basic ${Buffer.from("client-1:secret-1").toString("base64")}`);

      const body = new URLSearchParams(req.body);
      expect(body.get("grant_type")).toBe("authorization_code");
      expect(body.get("code")).toBe("auth-code");
      expect(body.get("redirect_uri")).toBe("https://example.com/callback");

      expect(tokens).toEqual({
        accessToken: "access-tok",
        refreshToken: "refresh-tok",
        tokenType: "bearer",
        expiresAt: Date.now() + 3600 * 1000,
        refreshTokenExpiresAt: Date.now() + 8640000 * 1000,
        realmId: "123145",
        companyId: "123145",
      });
    });

    it("omits realmId when the response has none", async () => {
      const fake = createFakeFetch();
      const client = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
      fake.queue(
        jsonResponse(200, {
          token_type: "bearer",
          access_token: "a",
          refresh_token: "r",
          expires_in: 3600,
          x_refresh_token_expires_in: 8640000,
        }),
      );
      const tokens = await client.refresh("r");
      expect(tokens.realmId).toBeUndefined();
      expect("realmId" in tokens).toBe(false);
      expect("companyId" in tokens).toBe(false);
    });
  });

  describe("refresh", () => {
    it("sends grant_type=refresh_token with the given token", async () => {
      const fake = createFakeFetch();
      const client = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
      fake.queue(
        jsonResponse(200, {
          token_type: "bearer",
          access_token: "a2",
          refresh_token: "r2",
          expires_in: 3600,
          x_refresh_token_expires_in: 8640000,
        }),
      );
      await client.refresh("old-refresh");
      const body = new URLSearchParams(fake.requests[0]!.body);
      expect(body.get("grant_type")).toBe("refresh_token");
      expect(body.get("refresh_token")).toBe("old-refresh");
    });
  });

  describe("revoke", () => {
    it("sends Basic auth + the token as a form field, resolves on 200", async () => {
      const fake = createFakeFetch();
      const client = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
      fake.queue(new Response(null, { status: 200 }));
      await expect(client.revoke("some-token")).resolves.toBeUndefined();
      const req = fake.requests[0]!;
      expect(req.url).toBe("https://api.tenkeybridge.com/oauth2/v1/revoke");
      expect(req.headers.authorization).toBe(`Basic ${Buffer.from("c:s").toString("base64")}`);
      const body = new URLSearchParams(req.body);
      expect(body.get("token")).toBe("some-token");
    });
  });

  describe("errors", () => {
    it("throws TenkeyBridgeOAuthError with the error code on a non-2xx response", async () => {
      const fake = createFakeFetch();
      const client = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
      fake.queue(
        jsonResponse(400, {
          error: "invalid_grant",
          error_description: "Refresh token is invalid, expired, revoked, or already rotated.",
        }),
      );
      await expect(client.refresh("bad")).rejects.toMatchObject({
        name: "TenkeyBridgeOAuthError",
        status: 400,
        error: "invalid_grant",
        errorDescription: "Refresh token is invalid, expired, revoked, or already rotated.",
      });
    });

    it("is an instance of TenkeyBridgeOAuthError", async () => {
      const fake = createFakeFetch();
      const client = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch });
      fake.queue(jsonResponse(401, { error: "invalid_client" }));
      await expect(client.refresh("bad")).rejects.toBeInstanceOf(TenkeyBridgeOAuthError);
    });
  });
});
