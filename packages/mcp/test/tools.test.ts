import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";
import { connectTo } from "./helpers/connect.js";
import { fakeGateway } from "./helpers/fakeGateway.js";

async function harness(overrides: Record<string, unknown> = {}) {
  const { client: gateway, calls } = fakeGateway(overrides);
  const client = await connectTo(buildServer(gateway));
  return { client, calls };
}

function text(res: Record<string, unknown>): string {
  return (res.content as Array<{ type: string; text: string }>)[0]!.text;
}

describe("query", () => {
  it("resolves entity case-insensitively and forwards options", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({
      name: "query",
      arguments: { entity: "invoice", where: "TxnDate >= '2026-01-01'", maxResults: 5 },
    });
    expect(res.isError).toBeFalsy();
    expect(JSON.parse(text(res)).entities[0].DocNumber).toBe("INV-1");
    expect(calls[0]).toMatchObject({ method: "query", args: ["Invoice", { where: "TxnDate >= '2026-01-01'", maxResults: 5 }] });
  });

  it("explains unknown entities and points at the catalog", async () => {
    const { client } = await harness();
    const res = await client.callTool({ name: "query", arguments: { entity: "Widget" } });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("compat://catalog");
  });

  it("answers gap entities from the compat catalog instead of calling out", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({ name: "query", arguments: { entity: "Attachable" } });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("UNSUPPORTED_BY_DESKTOP");
    expect(calls).toHaveLength(0);
  });

  it("points live platform endpoints at their REST path instead of implying a tool can serve them", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({ name: "query", arguments: { entity: "Reports" } });
    expect(res.isError).toBe(true);
    const body = text(res);
    expect(body).toContain("platform endpoint");
    expect(body).toContain("Use the run_report tool.");
    expect(body).not.toContain("Call the REST API directly");
    expect(body).toContain("compat://entity/reports");
    expect(calls).toHaveLength(0);
  });
});

describe("get", () => {
  it("fetches by id", async () => {
    const { client } = await harness();
    const res = await client.callTool({ name: "get", arguments: { entity: "Invoice", id: "42" } });
    expect(JSON.parse(text(res)).Id).toBe("42");
  });

  it("requires id for non-singletons", async () => {
    const { client } = await harness();
    const res = await client.callTool({ name: "get", arguments: { entity: "Invoice" } });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/id/i);
  });

  it("serves singletons without an id", async () => {
    const { client } = await harness();
    const res = await client.callTool({ name: "get", arguments: { entity: "CompanyInfo" } });
    expect(JSON.parse(text(res)).CompanyName).toBe("ExampleCo");
  });
});

describe("writes", () => {
  it("creates", async () => {
    const { client } = await harness();
    const res = await client.callTool({
      name: "create",
      arguments: { entity: "invoice", payload: { CustomerRef: { value: "7" } } },
    });
    expect(JSON.parse(text(res)).Id).toBe("201");
  });

  it("blocks writes on read-only entities without a network call", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({
      name: "create",
      arguments: { entity: "CompanyInfo", payload: {} },
    });
    expect(res.isError).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("answers gap entities on create from the compat catalog instead of calling out", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({
      name: "create",
      arguments: { entity: "Attachable", payload: {} },
    });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("UNSUPPORTED_BY_DESKTOP");
    expect(calls).toHaveLength(0);
  });

  it("update requires payload.Id", async () => {
    const { client } = await harness();
    const res = await client.callTool({
      name: "update",
      arguments: { entity: "Invoice", payload: { DocNumber: "X" } },
    });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("Id");
  });

  it("delete forwards Id + SyncToken", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({
      name: "delete",
      arguments: { entity: "Invoice", id: "201", syncToken: "3" },
    });
    expect(res.isError).toBeFalsy();
    expect(calls[0]).toMatchObject({ method: "invoice.delete", args: [{ Id: "201", SyncToken: "3" }] });
  });

  it("void forwards Id + SyncToken and returns the post-void record", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({
      name: "void",
      arguments: { entity: "invoice", id: "201", syncToken: "3" },
    });
    expect(res.isError).toBeFalsy();
    expect(JSON.parse(text(res)).TotalAmt).toBe(0);
    expect(calls[0]).toMatchObject({ method: "invoice.void", args: [{ Id: "201", SyncToken: "3" }] });
  });

  it("void rejects non-voidable entities without a network call", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({
      name: "void",
      arguments: { entity: "Customer", id: "1", syncToken: "0" },
    });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("Voidable entities: Bill, BillPayment, CreditMemo, Deposit, InventoryAdjustment, Invoice, JournalEntry, Purchase, SalesReceipt, VendorCredit");
    expect(calls).toHaveLength(0);
  });

  it("void requires a syncToken", async () => {
    const { client, calls } = await harness();
    const res = await client.callTool({ name: "void", arguments: { entity: "Invoice", id: "201" } });
    expect(res.isError).toBe(true);
    expect(calls).toHaveLength(0);
  });
});

describe("error shaping", () => {
  it("renders TenkeyBridgeApiError as structured JSON with tkb fixes", async () => {
    const { TenkeyBridgeApiError } = await import("@tenkeybridge/client");
    const boom = new TenkeyBridgeApiError("AccountType not mapped", {
      status: 422,
      code: "UNMAPPED_ACCOUNT_TYPE",
      tkb: {
        code: "UNMAPPED_ACCOUNT_TYPE",
        causes: ["The Desktop AccountType has no QBO equivalent"],
        fixes: ["Use a mapped AccountType"],
        docsUrl: "https://docs.tenkeybridge.com/compatibility/",
      },
    });
    const { client } = await harness({
      invoice: { create: async () => { throw boom; } },
    });
    const res = await client.callTool({
      name: "create",
      arguments: { entity: "Invoice", payload: {} },
    });
    expect(res.isError).toBe(true);
    const parsed = JSON.parse(text(res));
    expect(parsed).toMatchObject({ status: 422, code: "UNMAPPED_ACCOUNT_TYPE" });
    expect(parsed.fixes).toContain("Use a mapped AccountType");
  });
});

describe("run_report", () => {
  it("calls client.report and returns the JSON", async () => {
    const calls: unknown[] = [];
    const { client } = await harness({
      report: async (n: string, p?: Record<string, string>) => { calls.push([n, p]); return { Header: { ReportName: n } }; },
    });
    const res = await client.callTool({ name: "run_report", arguments: { report: "CashFlow", params: { date_macro: "Last Month" } } });
    expect(res.isError).toBeFalsy();
    expect(calls).toEqual([["CashFlow", { date_macro: "Last Month" }]]);
    expect(text(res)).toContain('"ReportName": "CashFlow"');
  });

  it("tells the user to upgrade when the client has no report()", async () => {
    const { client } = await harness();
    const res = await client.callTool({ name: "run_report", arguments: { report: "CashFlow" } });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("0.5.0");
  });
});

describe("get_connection", () => {
  it("returns the connection status as JSON text", async () => {
    const conn = { online: false, transport: null, lastSeenAt: null };
    const { client } = await harness({ connection: async () => conn });
    const res = await client.callTool({ name: "get_connection", arguments: {} });
    expect(res.isError).toBeFalsy();
    expect(JSON.parse(text(res))).toEqual(conn);
  });

  it("tells the user to upgrade when the client has no connection()", async () => {
    const { client } = await harness();
    const res = await client.callTool({ name: "get_connection", arguments: {} });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("0.10.1");
  });
});

describe("set_cleared_status / get_cleared_status", () => {
  it("set_cleared_status maps the arguments onto client.setClearedStatus", async () => {
    const calls: unknown[] = [];
    const { client } = await harness({
      setClearedStatus: async (a: unknown, o: unknown) => { calls.push([a, o]); return { TxnId: "A-1", ClearedStatus: "Cleared" }; },
    });
    const res = await client.callTool({
      name: "set_cleared_status",
      arguments: { txn_id: "A-1", cleared_status: "Cleared", line_id: "B-2", txn_type: "Deposit", request_id: "r1" },
    });
    expect(res.isError).toBeFalsy();
    expect(calls).toEqual([[{ TxnId: "A-1", ClearedStatus: "Cleared", LineId: "B-2", TxnType: "Deposit" }, { requestId: "r1" }]]);
  });

  it("set_cleared_status rejects a Transfer type and a status QuickBooks sets itself", async () => {
    const { client } = await harness({ setClearedStatus: async () => ({}) });
    expect((await client.callTool({ name: "set_cleared_status", arguments: { txn_id: "A-1", cleared_status: "Cleared", txn_type: "Transfer" } })).isError).toBe(true);
    expect((await client.callTool({ name: "set_cleared_status", arguments: { txn_id: "A-1", cleared_status: "Reconciled" } })).isError).toBe(true);
  });

  it("get_cleared_status calls client.getClearedStatus", async () => {
    const calls: unknown[] = [];
    const { client } = await harness({
      getClearedStatus: async (a: unknown) => { calls.push(a); return { TxnId: "A-1", Splits: [] }; },
    });
    const res = await client.callTool({ name: "get_cleared_status", arguments: { txn_id: "A-1", txn_type: "Transfer" } });
    expect(res.isError).toBeFalsy();
    expect(calls).toEqual([{ txnId: "A-1", txnType: "Transfer" }]);
  });

  it("tells the user to upgrade when the client has no cleared status methods", async () => {
    const { client } = await harness();
    const res = await client.callTool({ name: "set_cleared_status", arguments: { txn_id: "A-1", cleared_status: "Cleared" } });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("0.8.0");
  });
});
