import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { TenkeyBridgeClient, isVoided } from "../src/index.js";
import { ENTITIES } from "../src/generated/entities.js";
import { createFakeFetch, jsonResponse } from "./helpers/fakeFetch.js";

/** Real post-void QBO JSON captured live from QuickBooks Enterprise 24 (wave 4). */
function real(name: string): Record<string, any> {
  const f = JSON.parse(readFileSync(new URL(`./fixtures/${name}.qbo.json`, import.meta.url), "utf8"));
  return (Object.values(f.response).find((v) => typeof v === "object" && v !== null && "Id" in v) as Record<string, any>);
}

function makeClient(fake: ReturnType<typeof createFakeFetch>) {
  return new TenkeyBridgeClient({ realmId: "123145", auth: { accessToken: "t" }, fetch: fake.fetch });
}

describe("void()", () => {
  it("is flagged voidable for exactly the entities the gateway can void", () => {
    const voidable = Object.values(ENTITIES)
      .filter((d) => d.voidable)
      .map((d) => d.name)
      .sort();
    expect(voidable).toEqual([
      "Bill",
      "BillPayment",
      "CreditMemo",
      "Deposit",
      "InventoryAdjustment",
      "Invoice",
      "JournalEntry",
      "Purchase",
      "SalesReceipt",
      "VendorCredit",
    ]);
  });

  it("POSTs ?operation=void with {Id, SyncToken} and returns the unwrapped record", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    const voided = { Id: "42", SyncToken: "3", TotalAmt: 0, PrivateNote: "VOID:" };
    fake.queue(jsonResponse(200, { Invoice: voided, time: "t" }));

    const res = await client.invoice.void({ Id: "42", SyncToken: "2" });

    expect(res).toEqual(voided);
    const req = fake.requests[0]!;
    const url = new URL(req.url);
    expect(req.method).toBe("POST");
    expect(url.pathname).toBe("/v3/company/123145/invoice");
    expect(url.searchParams.get("operation")).toBe("void");
    expect(JSON.parse(req.body!)).toEqual({ Id: "42", SyncToken: "2" });
  });

  it("forwards requestId as ?requestid= (and omits it otherwise)", async () => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { Invoice: { Id: "42" }, time: "t" }));
    fake.queue(jsonResponse(200, { Invoice: { Id: "42" }, time: "t" }));
    await client.invoice.void({ Id: "42", SyncToken: "2" }, { requestId: "void-42-a" });
    await client.invoice.void({ Id: "42", SyncToken: "2" });
    const u0 = new URL(fake.requests[0]!.url);
    expect(u0.searchParams.get("operation")).toBe("void");
    expect(u0.searchParams.get("requestid")).toBe("void-42-a");
    expect(new URL(fake.requests[1]!.url).searchParams.has("requestid")).toBe(false);
  });

  it.each([
    ["salesReceipt", "SalesReceipt", "salesreceipt"],
    ["purchase", "Purchase", "purchase"],
    ["billPayment", "BillPayment", "billpayment"],
  ] as const)("%s.void hits %s", async (accessor, name, path) => {
    const fake = createFakeFetch();
    const client = makeClient(fake);
    fake.queue(jsonResponse(200, { [name]: { Id: "1" }, time: "t" }));
    await client[accessor].void({ Id: "1", SyncToken: "0" });
    expect(new URL(fake.requests[0]!.url).pathname).toBe(`/v3/company/123145/${path}`);
  });

  it("is absent from entities that cannot be voided", () => {
    const client = makeClient(createFakeFetch());
    expect((client.customer as any).void).toBeUndefined();
    expect((client.payment as any).void).toBeUndefined();
    expect((client.account as any).void).toBeUndefined();
    expect((client.customerType as any).void).toBeUndefined();
  });
});

describe("isVoided() against real QuickBooks captures", () => {
  it.each(["check-today", "check-priormonth"])("%s: both the void response and the re-read are voided", (n) => {
    for (const k of ["voidresp", "get-after"]) {
      const rec = real(`wave4-void-${n}-${k}`);
      expect(rec.TotalAmt).toBe(0);
      expect(isVoided(rec)).toBe(true);
    }
  });

  it("check memo is `VOID: <memo> GJE, RGJE created on <void date>`; the date is the void date, not the check's TxnDate", () => {
    const prior = real("wave4-void-check-priormonth-get-after");
    expect(prior.TxnDate).toBe("2026-08-14");
    expect(prior.PrivateNote).toMatch(/^VOID: .+ GJE, RGJE created on \d{2}\/\d{2}\/\d{4}$/);
    expect(prior.PrivateNote).not.toContain("08/14/2026");
    expect(real("wave4-void-check-today-get-after").PrivateNote).toMatch(/^VOID: .+ GJE, RGJE created on \d{2}\/\d{2}\/\d{4}$/);
  });

  it("invoice with a memo: VOID: <memo>", () => {
    for (const k of ["voidresp", "get-after"]) {
      const rec = real(`wave4-void-invoice-${k}`);
      expect(rec.PrivateNote).toMatch(/^VOID: \S/);
      expect(isVoided(rec)).toBe(true);
    }
  });

  it("the same records are not voided if the marker or the zero total is missing", () => {
    const rec = real("wave4-void-check-today-get-after");
    expect(isVoided({ ...rec, TotalAmt: 25 })).toBe(false);
    expect(isVoided({ ...rec, PrivateNote: String(rec.PrivateNote).replace(/^VOID: /, "") })).toBe(false);
  });
});

describe("isVoided()", () => {
  // Shapes follow the post-void records real QB Enterprise 24 produced in the
  // parity probes (pinned in apps/gateway/test/sandbox.void.test.ts and
  // rest.void.test.ts), mapped to QBO JSON (Memo -> PrivateNote, totals -> TotalAmt).
  it("invoice voided without a memo: bare VOID:", () => {
    expect(isVoided({ Id: "1", TotalAmt: 0, PrivateNote: "VOID:" })).toBe(true);
  });

  it("invoice voided with a memo: VOID: <memo>", () => {
    expect(isVoided({ Id: "1", TotalAmt: 0, PrivateNote: "VOID: March retainer" })).toBe(true);
  });

  it("check (Purchase): VOID: <memo> GJE, RGJE created on MM/DD/YYYY", () => {
    expect(isVoided({ Id: "2", TotalAmt: 0, PrivateNote: "VOID: Fuel GJE, RGJE created on 05/04/2026" })).toBe(true);
    expect(isVoided({ Id: "2", TotalAmt: 0, PrivateNote: "VOID: GJE, RGJE created on 09/29/2026" })).toBe(true);
  });

  it("BillPayment: applications dropped, VOID:", () => {
    expect(isVoided({ Id: "3", TotalAmt: 0, PrivateNote: "VOID:", Line: [] })).toBe(true);
  });

  it("SalesReceipt voided with a memo", () => {
    expect(isVoided({ Id: "4", TotalAmt: 0, PrivateNote: "VOID: Walk-in" })).toBe(true);
  });

  it("negative: a real zero-dollar transaction without the prefix", () => {
    expect(isVoided({ Id: "5", TotalAmt: 0 })).toBe(false);
    expect(isVoided({ Id: "5", TotalAmt: 0, PrivateNote: "Warranty replacement" })).toBe(false);
    expect(isVoided({ Id: "5", TotalAmt: 0, PrivateNote: "" })).toBe(false);
  });

  it("negative: a memo that merely contains VOID later in the text", () => {
    expect(isVoided({ Id: "6", TotalAmt: 0, PrivateNote: "Do not VOID: keep open" })).toBe(false);
    expect(isVoided({ Id: "6", TotalAmt: 0, PrivateNote: "Customer asked to void this later" })).toBe(false);
    expect(isVoided({ Id: "6", TotalAmt: 0, PrivateNote: "void: lowercase" })).toBe(false);
    expect(isVoided({ Id: "6", TotalAmt: 0, PrivateNote: " VOID: leading space" })).toBe(false);
  });

  it("negative: VOID: memo but non-zero total, or missing fields", () => {
    expect(isVoided({ Id: "7", TotalAmt: 100, PrivateNote: "VOID: pending" })).toBe(false);
    expect(isVoided({ Id: "7", PrivateNote: "VOID:" })).toBe(false);
    expect(isVoided({ Id: "7", TotalAmt: "0", PrivateNote: "VOID:" })).toBe(false);
    expect(isVoided({})).toBe(false);
    expect(isVoided(null)).toBe(false);
    expect(isVoided(undefined)).toBe(false);
  });
});
