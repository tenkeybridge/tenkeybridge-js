import { describe, expect, it } from "vitest";
import { TenkeyBridgeApiError, type AccessSummary } from "@tenkeybridge/client";
import { buildServer } from "../src/server.js";
import { toolVisible } from "../src/access.js";
import { connectTo } from "./helpers/connect.js";
import { fakeGateway } from "./helpers/fakeGateway.js";

const readOnly: AccessSummary = { preset: "read_only", canRead: true, canWrite: false, rules: [{ entity: "*", ops: ["read"] }] };
const full: AccessSummary = { preset: "full", canRead: true, canWrite: true, rules: [{ entity: "*", ops: ["read", "create", "update", "delete", "void", "send"] }] };

async function toolNames(access?: AccessSummary, overrides: Record<string, unknown> = {}) {
  const { client: gateway, calls } = fakeGateway(overrides);
  const client = await connectTo(buildServer(gateway, access));
  const { tools } = await client.listTools();
  return { names: tools.map((t) => t.name), client, calls };
}

describe("tool filtering from the access block", () => {
  it("lists every tool when there is no access block (older gateway)", async () => {
    const { names } = await toolNames(undefined);
    for (const n of ["query", "get", "create", "update", "delete", "void", "run_report", "get_connection", "set_cleared_status", "get_cleared_status"]) {
      expect(names).toContain(n);
    }
  });

  it("lists every tool for full access", async () => {
    const { names } = await toolNames(full);
    expect(names).toContain("create");
    expect(names).toContain("void");
  });

  it("hides write tools for a read-only key and keeps the read tools", async () => {
    const { names } = await toolNames(readOnly);
    for (const n of ["create", "update", "delete", "void", "set_cleared_status"]) expect(names).not.toContain(n);
    for (const n of ["query", "get", "run_report", "get_cleared_status"]) expect(names).toContain(n);
  });

  it("keeps only the operations a custom policy grants; reports need Report", async () => {
    const custom: AccessSummary = {
      preset: "custom", canRead: true, canWrite: true,
      rules: [{ entity: "@sales", ops: ["read", "create"] }],
    };
    const { names } = await toolNames(custom);
    expect(names).toContain("create");
    expect(names).not.toContain("update");
    expect(names).not.toContain("delete");
    expect(names).not.toContain("run_report");
  });

  it("get_connection stays visible to a key with no read op (the gateway exempts GET /connection)", async () => {
    const writeOnly: AccessSummary = {
      preset: "custom", canRead: false, canWrite: true,
      rules: [{ entity: "Customer", ops: ["create"] }],
    };
    const { names } = await toolNames(writeOnly);
    expect(names).toContain("get_connection");
    expect(names).not.toContain("query");
  });

  it("a company limit narrows further (both layers must grant)", () => {
    const limited: AccessSummary = { ...full, companyRules: [{ entity: "*", ops: ["read"] }] };
    expect(toolVisible(limited, "create")).toBe(false);
    expect(toolVisible(limited, "query")).toBe(true);
  });

  it("still surfaces SCOPE_DENIED text, with a do-not-retry hint, if a visible tool is refused", async () => {
    const err = new TenkeyBridgeApiError("Access denied This credential is not allowed to create Invoice.", {
      status: 403, code: "SCOPE_DENIED", type: "AuthorizationFault",
      tkb: { code: "SCOPE_DENIED", causes: [], fixes: ["Ask an admin to widen access."], docsUrl: "https://docs.tenkeybridge.com/guide/restricted-keys" },
    });
    const { client } = await toolNames(full, { invoice: { create: async () => { throw err; } } });
    const res = await client.callTool({ name: "create", arguments: { entity: "Invoice", payload: {} } });
    expect(res.isError).toBe(true);
    const body = (res.content as Array<{ text: string }>)[0]!.text;
    expect(body).toContain("SCOPE_DENIED");
    expect(body).toContain("widen");
    expect(body).toContain("Do not retry");
  });
  it("surfaces IP_NOT_ALLOWED with the address-list hint and a do-not-retry note", async () => {
    const err = new TenkeyBridgeApiError("Request IP is not on this app's allow-list The request came from 198.51.100.9.", {
      status: 403, code: "IP_NOT_ALLOWED", type: "AuthorizationFault",
      tkb: { code: "IP_NOT_ALLOWED", causes: [], fixes: ["Add the address in the portal."], docsUrl: "https://docs.tenkeybridge.com/guide/ip-allowlist" },
    });
    const { client } = await toolNames(full, { invoice: { create: async () => { throw err; } } });
    const res = await client.callTool({ name: "create", arguments: { entity: "Invoice", payload: {} } });
    expect(res.isError).toBe(true);
    const body = (res.content as Array<{ text: string }>)[0]!.text;
    expect(body).toContain("IP_NOT_ALLOWED");
    expect(body).toContain("198.51.100.9");
    expect(body).toContain("Allowed IP addresses");
    expect(body).toContain("Do not retry");
  });
});
