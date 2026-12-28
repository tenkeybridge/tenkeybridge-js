import { describe, it, expect } from "vitest";
import { TenkeyBridgeClient } from "../src/client.js";
import { TenkeyBridgeApiError } from "../src/errors.js";
import type { Item } from "../src/generated/entities.js";
import { createFakeFetch, jsonResponse } from "./helpers/fakeFetch.js";

const REALM_ID = "123145";

function makeClient(fake: ReturnType<typeof createFakeFetch>) {
  return new TenkeyBridgeClient({
    realmId: REALM_ID,
    auth: { accessToken: "static-token" },
    fetch: fake.fetch,
  });
}

describe("TenkeyBridgeClient", () => {
  it("sends the bearer header and the expected URL shape for get()", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { Invoice: { Id: "42", SyncToken: "0" }, time: "2026-07-29T00:00:00Z" }));

    const invoice = await client.invoice.get("42");

    expect(invoice).toEqual({ Id: "42", SyncToken: "0" });
    const req = fake.requests[0]!;
    expect(req.method).toBe("GET");
    expect(req.url).toBe(`https://api.tenkeybridge.com/v3/company/${REALM_ID}/invoice/42`);
    expect(req.headers.authorization).toBe("Bearer static-token");
    expect(req.headers.accept).toBe("application/json");
  });

  it("builds the full query URL including the encoded query string", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(
      jsonResponse(200, {
        QueryResponse: { Invoice: [], startPosition: 1, maxResults: 0 },
        time: "2026-07-29T00:00:00Z",
      }),
    );

    await client.query("Invoice", { where: "TotalAmt > '100'", maxResults: 10, startPosition: 21 });

    const req = fake.requests[0]!;
    const url = new URL(req.url);
    expect(url.origin + url.pathname).toBe(`https://api.tenkeybridge.com/v3/company/${REALM_ID}/query`);
    expect(url.searchParams.get("query")).toBe(
      "select * from Invoice where TotalAmt > '100' startposition 21 maxresults 10",
    );
  });

  it("companyInfo.get() has no id argument and targets /companyinfo/<realmId>", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { CompanyInfo: { Id: REALM_ID }, time: "t" }));

    const info = await client.companyInfo.get();

    expect(info).toEqual({ Id: REALM_ID });
    expect(fake.requests[0]!.url).toBe(`https://api.tenkeybridge.com/v3/company/${REALM_ID}/companyinfo/${REALM_ID}`);
  });

  it("preferences.get() targets /preferences/1", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { Preferences: { Id: "1" }, time: "t" }));

    const prefs = await client.preferences.get();

    expect(prefs).toEqual({ Id: "1" });
    expect(fake.requests[0]!.url).toBe(`https://api.tenkeybridge.com/v3/company/${REALM_ID}/preferences/1`);
  });

  it("create() POSTs the payload as JSON to the entity path", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { Invoice: { Id: "99" }, time: "t" }));

    const payload = { CustomerRef: { value: "1" }, TotalAmt: 100 };
    const created = await client.invoice.create(payload);

    expect(created).toEqual({ Id: "99" });
    const req = fake.requests[0]!;
    expect(req.method).toBe("POST");
    expect(req.url).toBe(`https://api.tenkeybridge.com/v3/company/${REALM_ID}/invoice`);
    expect(req.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(req.body!)).toEqual(payload);
  });

  it("update() adds ?operation=update", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { Invoice: { Id: "42", SyncToken: "1" }, time: "t" }));

    await client.invoice.update({ Id: "42", TotalAmt: 200 });

    const req = fake.requests[0]!;
    const url = new URL(req.url);
    expect(url.pathname).toBe(`/v3/company/${REALM_ID}/invoice`);
    expect(url.searchParams.get("operation")).toBe("update");
    expect(JSON.parse(req.body!)).toEqual({ Id: "42", TotalAmt: 200 });
  });

  it("delete() adds ?operation=delete", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { time: "t" }));

    await client.invoice.delete({ Id: "42", SyncToken: "1" });

    const req = fake.requests[0]!;
    const url = new URL(req.url);
    expect(url.searchParams.get("operation")).toBe("delete");
    expect(JSON.parse(req.body!)).toEqual({ Id: "42", SyncToken: "1" });
  });

  it("passes requestId as the requestid query parameter on create, update and delete", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { Invoice: { Id: "1" }, time: "t" }));
    fake.queue(jsonResponse(200, { Invoice: { Id: "1" }, time: "t" }));
    fake.queue(jsonResponse(200, { time: "t" }));

    await client.invoice.create({ TotalAmt: 1 }, { requestId: "req-abc" });
    await client.invoice.update({ Id: "1", TotalAmt: 2 }, { requestId: "req-def" });
    await client.invoice.delete({ Id: "1", SyncToken: "0" }, { requestId: "req-ghi" });

    const u = fake.requests.map((r) => new URL(r.url));
    expect(u.map((x) => x.searchParams.get("requestid"))).toEqual(["req-abc", "req-def", "req-ghi"]);
    expect(u[1]!.searchParams.get("operation")).toBe("update");
    expect(u[2]!.searchParams.get("operation")).toBe("delete");
  });

  it("omits requestid entirely when no option is given", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { Invoice: { Id: "1" }, time: "t" }));
    await client.invoice.create({ TotalAmt: 1 });
    expect(new URL(fake.requests[0]!.url).searchParams.has("requestid")).toBe(false);
  });

  it("throws TenkeyBridgeApiError with code/status/tkb hints preserved on a fault response", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(
      jsonResponse(
        400,
        {
          Fault: {
            Error: [{ Message: "Invalid query", Detail: "Bad WHERE clause", code: "QUERY_PARSER_ERROR" }],
            type: "ValidationFault",
          },
          time: "t",
          tkb: {
            code: "QUERY_PARSER_ERROR",
            causes: ["Malformed WHERE clause"],
            fixes: ["Check the query subset docs"],
            docsUrl: "https://docs.tenkeybridge.com/reference/error-codes.html",
          },
        },
      ),
    );

    const err = await client.rawQuery("select * from bogus").catch((e: unknown) => e);

    expect(err).toBeInstanceOf(TenkeyBridgeApiError);
    const apiErr = err as TenkeyBridgeApiError;
    expect(apiErr.status).toBe(400);
    expect(apiErr.code).toBe("QUERY_PARSER_ERROR");
    expect(apiErr.tkb).toEqual({
      code: "QUERY_PARSER_ERROR",
      causes: ["Malformed WHERE clause"],
      fixes: ["Check the query subset docs"],
      docsUrl: "https://docs.tenkeybridge.com/reference/error-codes.html",
    });
  });

  it("retries once on 401 by invalidating and refetching a token, then succeeds", async () => {
    const fake = createFakeFetch();
    const client = new TenkeyBridgeClient({
      realmId: REALM_ID,
      auth: {
        clientId: "cid",
        clientSecret: "secret",
        refreshToken: "seed-refresh",
      },
      fetch: fake.fetch,
    });
    // First getAccessToken() call triggers an oauth refresh (no cached token yet).
    fake.queue(
      jsonResponse(200, {
        token_type: "bearer",
        access_token: "token-1",
        refresh_token: "refresh-2",
        expires_in: 3600,
        x_refresh_token_expires_in: 8_640_000,
      }),
    );
    // The API call with token-1 comes back 401.
    fake.queue(
      jsonResponse(401, {
        Fault: { Error: [{ Message: "Invalid or expired access token.", Detail: "", code: "AUTHENTICATION_FAILED" }], type: "ValidationFault" },
        time: "t",
      }),
    );
    // invalidate() forces another oauth refresh for a fresh token.
    fake.queue(
      jsonResponse(200, {
        token_type: "bearer",
        access_token: "token-2",
        refresh_token: "refresh-3",
        expires_in: 3600,
        x_refresh_token_expires_in: 8_640_000,
      }),
    );
    // Retried API call with token-2 succeeds.
    fake.queue(jsonResponse(200, { Invoice: { Id: "1" }, time: "t" }));

    const invoice = await client.invoice.get("1");

    expect(invoice).toEqual({ Id: "1" });
    // requests: [oauth refresh, api 401, oauth refresh, api 200]
    expect(fake.requests).toHaveLength(4);
    expect(fake.requests[1]!.headers.authorization).toBe("Bearer token-1");
    expect(fake.requests[3]!.headers.authorization).toBe("Bearer token-2");
  });

  it("queryAll pages via startposition until a short page ends iteration", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    const page1 = Array.from({ length: 2 }, (_, i) => ({ Id: String(i + 1) }));
    const page2 = [{ Id: "3" }];
    fake.queue(
      jsonResponse(200, { QueryResponse: { Item: page1, startPosition: 1, maxResults: 2 }, time: "t" }),
    );
    fake.queue(
      jsonResponse(200, { QueryResponse: { Item: page2, startPosition: 3, maxResults: 1 }, time: "t" }),
    );

    const seen: Item[] = [];
    for await (const item of client.item.queryAll({ maxResults: 2 })) {
      seen.push(item);
    }

    expect(seen).toEqual([{ Id: "1" }, { Id: "2" }, { Id: "3" }]);
    expect(fake.requests).toHaveLength(2);
    const url1 = new URL(fake.requests[0]!.url);
    const url2 = new URL(fake.requests[1]!.url);
    expect(url1.searchParams.get("query")).toBe("select * from Item startposition 1 maxresults 2");
    expect(url2.searchParams.get("query")).toBe("select * from Item startposition 3 maxresults 2");
  });

  it("a read-only entity (customerType) has no create/update/delete at runtime", () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((client.customerType as any).create).toBeUndefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((client.customerType as any).update).toBeUndefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((client.customerType as any).delete).toBeUndefined();
  });
});

// Type-level only (never invoked — `tsc --noEmit` checks this function body,
// but vitest never calls it, so it can't throw at runtime). CustomerType is
// read-only (write: "none"): create() must not exist on its accessor type.
// If accessor gating regresses and `.create` starts existing, the expect-error
// suppression below becomes a typecheck failure of its own (unused directive).
function _typeOnly_readOnlyEntityHasNoWriteMethods(client: TenkeyBridgeClient): void {
  // @ts-expect-error - customerType is read-only; create() does not exist on its accessor type
  client.customerType.create({ DisplayName: "widget" });
}
void _typeOnly_readOnlyEntityHasNoWriteMethods;

describe("companyId (0.4.0) and the deprecated realmId alias", () => {
  const auth = { accessToken: "t" };

  it("builds /v3/company/{companyId} URLs from companyId", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, { Invoice: { Id: "42" }, time: "t" }));
    const c = new TenkeyBridgeClient({ companyId: "9130350000000000", auth, fetch: fake.fetch });
    await c.invoice.get("42");
    expect(fake.requests[0]!.url).toBe("https://api.tenkeybridge.com/v3/company/9130350000000000/invoice/42");
    expect(c.companyId).toBe("9130350000000000");
    expect(c.realmId).toBe("9130350000000000");
  });

  it("still accepts realmId alone, exactly as 0.3.0 did", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, { Invoice: { Id: "42" }, time: "t" }));
    const c = new TenkeyBridgeClient({ realmId: "123145", auth, fetch: fake.fetch });
    await c.invoice.get("42");
    expect(fake.requests[0]!.url).toBe("https://api.tenkeybridge.com/v3/company/123145/invoice/42");
    expect(c.companyId).toBe("123145");
  });

  it("accepts both when they agree", () => {
    expect(new TenkeyBridgeClient({ companyId: "1", realmId: "1", auth }).companyId).toBe("1");
  });

  it("throws when both are given and disagree", () => {
    expect(() => new TenkeyBridgeClient({ companyId: "1", realmId: "2", auth })).toThrow(/companyId and realmId/);
  });

  it("treats an empty string as unset", () => {
    expect(new TenkeyBridgeClient({ companyId: "", realmId: "7", auth }).companyId).toBe("7");
    expect(() => new TenkeyBridgeClient({ companyId: "", auth })).toThrow(/companyId is required/);
    expect(() => new TenkeyBridgeClient({ realmId: "", auth } as never)).toThrow(/companyId is required/);
  });

  it("throws when neither is given", () => {
    expect(() => new TenkeyBridgeClient({ auth } as never)).toThrow(/companyId is required/);
  });
});
