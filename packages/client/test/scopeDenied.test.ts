import { describe, it, expect } from "vitest";
import { ScopeDeniedError, TenkeyBridgeApiError, TenkeyBridgeClient } from "../src/index.js";
import { createFakeFetch, jsonResponse } from "./helpers/fakeFetch.js";

const denied = {
  Fault: {
    Error: [{ Message: "Access denied", Detail: "This credential is not allowed to create Invoice.", code: "SCOPE_DENIED" }],
    type: "AuthorizationFault",
  },
  tkb: { code: "SCOPE_DENIED", causes: [], fixes: ["Ask an admin to widen access."], docsUrl: "https://docs.tenkeybridge.com/guide/restricted-keys" },
  time: "t",
};
const make = (fake: ReturnType<typeof createFakeFetch>) =>
  new TenkeyBridgeClient({ companyId: "123", auth: { accessToken: "t" }, fetch: fake.fetch, baseUrl: "https://api.example.test" });

describe("SCOPE_DENIED", () => {
  it("becomes a ScopeDeniedError (still a TenkeyBridgeApiError), definitely not applied", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(403, denied));
    const err = await make(fake).invoice.create({ Line: [] } as never).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ScopeDeniedError);
    expect(err).toBeInstanceOf(TenkeyBridgeApiError);
    const e = err as ScopeDeniedError;
    expect(e.status).toBe(403);
    expect(e.code).toBe("SCOPE_DENIED");
    expect(e.definitelyNotApplied).toBe(true);
    expect(e.tkb?.fixes[0]).toContain("widen");
  });

  it("is never retried and never triggers a token refresh", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(403, denied));
    fake.queue(jsonResponse(200, { Invoice: { Id: "1" } }));
    await make(fake).invoice.create({ Line: [] } as never).catch(() => undefined);
    expect(fake.requests).toHaveLength(1);
  });

  it("other 403s stay a plain TenkeyBridgeApiError", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(403, { Fault: { Error: [{ Message: "m", Detail: "d", code: "AUTHORIZATION_FAILED" }], type: "AuthorizationFault" } }));
    const err = await make(fake).query("Invoice").catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(ScopeDeniedError);
    expect(err).toBeInstanceOf(TenkeyBridgeApiError);
  });
});

describe("client.access()", () => {
  it("reads the access block from /entitlements", async () => {
    const fake = createFakeFetch();
    const access = { preset: "read_only", canRead: true, canWrite: false, rules: [{ entity: "*", ops: ["read"] }] };
    fake.queue(jsonResponse(200, { Entitlements: { realmId: "123", access }, time: "t" }));
    expect(await make(fake).access()).toEqual(access);
    expect(fake.requests[0]!.url).toBe("https://api.example.test/v3/company/123/entitlements");
  });

  it("returns undefined against a gateway without the access block", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, { Entitlements: { realmId: "123" }, time: "t" }));
    expect(await make(fake).access()).toBeUndefined();
  });
});

describe("client.connection()", () => {
  it("GETs /connection and returns the inner Connection object", async () => {
    const fake = createFakeFetch();
    const conn = { online: true, transport: "qbwc", lastSeenAt: "2026-11-27T10:00:00.000Z" };
    fake.queue(jsonResponse(200, { Connection: conn, time: "t" }));
    expect(await make(fake).connection()).toEqual(conn);
    expect(fake.requests[0]!.url).toBe("https://api.example.test/v3/company/123/connection");
  });

  it("an offline file is a 200 with online false", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, { Connection: { online: false, transport: null, lastSeenAt: null }, time: "t" }));
    expect(await make(fake).connection()).toEqual({ online: false, transport: null, lastSeenAt: null });
  });
});
