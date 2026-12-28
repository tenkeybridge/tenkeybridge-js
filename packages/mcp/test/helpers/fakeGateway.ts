import type { GatewayClient } from "../../src/tools.js";

export interface Call { method: string; args: unknown[] }

/** Minimal in-memory stand-in for TenkeyBridgeClient: generic query + accessors. */
export function fakeGateway(overrides: Record<string, unknown> = {}): { client: GatewayClient; calls: Call[] } {
  const calls: Call[] = [];
  const record = (method: string, ...args: unknown[]) => { calls.push({ method, args }); };
  const client = {
    query: async (entity: string, opts?: unknown) => {
      record("query", entity, opts);
      return { entities: [{ Id: "1", DocNumber: "INV-1" }], startPosition: 1, maxResults: 1 };
    },
    invoice: {
      get: async (id: string) => { record("invoice.get", id); return { Id: id, DocNumber: "INV-1" }; },
      create: async (payload: unknown) => { record("invoice.create", payload); return { Id: "201", ...(payload as object) }; },
      update: async (payload: unknown) => { record("invoice.update", payload); return payload; },
      delete: async (args: unknown) => { record("invoice.delete", args); return { Invoice: { Id: "201", status: "Deleted" } }; },
      void: async (args: unknown) => { record("invoice.void", args); return { Id: "201", TotalAmt: 0, PrivateNote: "VOID:" }; },
    },
    companyInfo: {
      get: async () => { record("companyInfo.get"); return { CompanyName: "ExampleCo" }; },
    },
    ...overrides,
  };
  return { client: client as unknown as GatewayClient, calls };
}
