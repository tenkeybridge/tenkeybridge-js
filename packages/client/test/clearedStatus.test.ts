import { describe, it, expect } from "vitest";
import { TenkeyBridgeClient } from "../src/index.js";
import { createFakeFetch, jsonResponse } from "./helpers/fakeFetch.js";

const make = (fake: ReturnType<typeof createFakeFetch>) =>
  new TenkeyBridgeClient({ companyId: "123", auth: { accessToken: "t" }, fetch: fake.fetch, baseUrl: "https://api.example.test" });

describe("client.setClearedStatus / getClearedStatus", () => {
  it("POSTs /clearedstatus with the body and requestid, and unwraps ClearedStatus", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, { ClearedStatus: { TxnId: "A-1", LineId: "B-2", ClearedStatus: "Cleared" }, time: "2026-10-26T00:00:00Z" }));
    const r = await make(fake).setClearedStatus({ TxnId: "A-1", LineId: "B-2", ClearedStatus: "Cleared", TxnType: "Deposit" }, { requestId: "rq-1" });
    expect(r).toEqual({ TxnId: "A-1", LineId: "B-2", ClearedStatus: "Cleared" });
    const req = fake.requests[0]!;
    expect(req.method).toBe("POST");
    expect(req.url).toBe("https://api.example.test/v3/company/123/clearedstatus?requestid=rq-1");
    expect(JSON.parse(String(req.body))).toEqual({ TxnId: "A-1", LineId: "B-2", ClearedStatus: "Cleared", TxnType: "Deposit" });
  });

  it("sends no requestid when none is given", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, { ClearedStatus: { TxnId: "A-1", ClearedStatus: "NotCleared" } }));
    await make(fake).setClearedStatus({ TxnId: "A-1", ClearedStatus: "NotCleared" });
    expect(fake.requests[0]!.url).toBe("https://api.example.test/v3/company/123/clearedstatus");
  });

  it("GETs the read-back with txnid and txntype", async () => {
    const fake = createFakeFetch();
    const rb = { TxnId: "A-1", TxnType: "Purchase", TxnDate: "2026-10-26", Splits: [{ AccountRef: { value: "L", name: "Checking" }, Role: "Header", ClearedStatus: "Cleared", Amount: -5, SetByTxnId: true }] };
    fake.queue(jsonResponse(200, { ClearedStatus: rb, time: "t" }));
    const r = await make(fake).getClearedStatus({ txnId: "A-1", txnType: "Purchase" });
    expect(r).toEqual(rb);
    const req = fake.requests[0]!;
    expect(req.method).toBe("GET");
    expect(req.url).toBe("https://api.example.test/v3/company/123/clearedstatus?txnid=A-1&txntype=Purchase");
  });
});
