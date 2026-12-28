import { describe, it, expect } from "vitest";
import { IpNotAllowedError, TenkeyBridgeApiError, TenkeyBridgeClient, TenkeyBridgeOAuthError, OAuthClient } from "../src/index.js";
import { createFakeFetch, jsonResponse } from "./helpers/fakeFetch.js";

const denied = {
  Fault: {
    Error: [{
      Message: "Request IP is not on this app's allow-list",
      Detail: "The request came from 198.51.100.9, which is not on the allow-list of \"Billing sync\".",
      code: "IP_NOT_ALLOWED",
    }],
    type: "AuthorizationFault",
  },
  tkb: { code: "IP_NOT_ALLOWED", causes: [], fixes: ["Add the address in the portal."], docsUrl: "https://docs.tenkeybridge.com/guide/ip-allowlist" },
  time: "t",
};
const oauthDenied = {
  error: "unauthorized_client",
  error_description: "IP 198.51.100.9 is not on this app's allow-list. Change the list in the portal.",
  tkb_code: "IP_NOT_ALLOWED",
};
const fresh = { token_type: "bearer", access_token: "a2", refresh_token: "r2", expires_in: 3600, x_refresh_token_expires_in: 8_640_000 };

const make = (fake: ReturnType<typeof createFakeFetch>, auth: object = { accessToken: "t" }) =>
  new TenkeyBridgeClient({ companyId: "123", auth: auth as never, fetch: fake.fetch, baseUrl: "https://api.example.test" });

describe("IP_NOT_ALLOWED on API calls", () => {
  it("becomes an IpNotAllowedError (still a TenkeyBridgeApiError), definitely not applied", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(403, denied));
    const err = await make(fake).invoice.create({ Line: [] } as never).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(IpNotAllowedError);
    expect(err).toBeInstanceOf(TenkeyBridgeApiError);
    const e = err as IpNotAllowedError;
    expect(e.status).toBe(403);
    expect(e.code).toBe("IP_NOT_ALLOWED");
    expect(e.name).toBe("IpNotAllowedError");
    expect(e.definitelyNotApplied).toBe(true);
    expect(e.message).toContain("198.51.100.9");
    expect(e.tkb?.docsUrl).toContain("ip-allowlist");
  });

  it("is never retried and never triggers a token refresh", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, fresh)); // the first token fetch for a refresh-token-only client
    fake.queue(jsonResponse(403, denied));
    fake.queue(jsonResponse(200, fresh)); // would be consumed if the library wrongly refreshed again
    fake.queue(jsonResponse(200, { Invoice: { Id: "1" } }));
    await make(fake, { refreshToken: "r1", clientId: "c", clientSecret: "s" }).invoice.create({ Line: [] } as never).catch(() => undefined);
    expect(fake.requests.filter((r) => r.url.includes("/oauth2/v1/tokens"))).toHaveLength(1);
    expect(fake.requests.filter((r) => r.url.includes("/v3/company"))).toHaveLength(1);
  });

  it("other 403s stay a plain TenkeyBridgeApiError", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(403, { Fault: { Error: [{ Message: "m", Detail: "d", code: "AUTHORIZATION_FAILED" }], type: "AuthorizationFault" } }));
    const err = await make(fake).invoice.create({ Line: [] } as never).catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(IpNotAllowedError);
    expect(err).toBeInstanceOf(TenkeyBridgeApiError);
  });
});

describe("IP_NOT_ALLOWED on the token endpoint", () => {
  it("a refused refresh throws IpNotAllowedError once, with no retry loop", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(400, oauthDenied));
    fake.queue(jsonResponse(200, fresh));
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch, baseUrl: "https://api.example.test" });
    const err = await oauth.refresh("r1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(IpNotAllowedError);
    const e = err as IpNotAllowedError;
    expect(e.status).toBe(400);
    expect(e.code).toBe("IP_NOT_ALLOWED");
    expect(e.definitelyNotApplied).toBe(true);
    expect(e.message).toContain("allow-list");
    expect(fake.requests).toHaveLength(1);
  });

  it("through a client holding a refresh token: one refresh attempt, then the typed error surfaces", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(400, oauthDenied));
    fake.queue(jsonResponse(200, fresh));
    const err = await make(fake, { refreshToken: "r1", clientId: "c", clientSecret: "s" })
      .invoice.get("1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(IpNotAllowedError);
    expect(fake.requests).toHaveLength(1);
  });

  it("other OAuth errors stay TenkeyBridgeOAuthError and carry no tkbCode", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(400, { error: "invalid_grant", error_description: "Refresh token is invalid." }));
    const oauth = new OAuthClient({ clientId: "c", clientSecret: "s", fetch: fake.fetch, baseUrl: "https://api.example.test" });
    const err = await oauth.refresh("r1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TenkeyBridgeOAuthError);
    expect(err).not.toBeInstanceOf(IpNotAllowedError);
    expect((err as TenkeyBridgeOAuthError).tkbCode).toBeUndefined();
  });
});
