import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it } from "vitest";
import { registerResources } from "../src/resources.js";
import { resolveCatalog, resolveEntityName, catalogSummary } from "../src/catalog.js";
import { connectTo } from "./helpers/connect.js";

function makeServer(): McpServer {
  const server = new McpServer({ name: "test", version: "0.0.0" });
  registerResources(server);
  return server;
}

describe("catalog helpers", () => {
  it("resolves case-insensitively", () => {
    expect(resolveCatalog("invoice")?.entity).toBe("Invoice");
    expect(resolveEntityName("INVOICE")).toBe("Invoice");
    expect(resolveEntityName("nope")).toBeUndefined();
  });

  it("summarizes without fields", () => {
    const row = catalogSummary().find((r) => r.entity === "Invoice");
    expect(row).toMatchObject({ verdict: "live" });
    expect(row && "fields" in row).toBe(false);
  });
});

describe("compat resources", () => {
  it("serves the catalog summary", async () => {
    const client = await connectTo(makeServer());
    const res = await client.readResource({ uri: "compat://catalog" });
    const rows = JSON.parse((res.contents[0] as { text: string }).text);
    expect(rows.find((r: { entity: string }) => r.entity === "Attachable")).toMatchObject({ verdict: "gap" });
  });

  it("serves full per-entity detail, case-insensitive", async () => {
    const client = await connectTo(makeServer());
    const res = await client.readResource({ uri: "compat://entity/invoice" });
    const entry = JSON.parse((res.contents[0] as { text: string }).text);
    expect(entry.entity).toBe("Invoice");
    expect(entry.fields.length).toBeGreaterThan(0);
  });

  it("lists per-entity resources", async () => {
    const client = await connectTo(makeServer());
    const listed = await client.listResources();
    const uris = listed.resources.map((r) => r.uri);
    expect(uris).toContain("compat://catalog");
    expect(uris).toContain("compat://entity/invoice");
  });
});
