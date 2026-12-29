import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PKG_VERSION } from "../src/version.js";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), "utf8"));

// The MCP Registry rejects a publish when server.json and the npm package disagree.
describe("server.json (MCP Registry)", () => {
  const pkg = read("package.json");
  const server = read("server.json");

  it("names the server as package.json mcpName does", () => {
    expect(server.name).toBe(pkg.mcpName);
  });

  it("carries the package version everywhere", () => {
    expect(pkg.version).toBe(PKG_VERSION);
    expect(server.version).toBe(pkg.version);
    expect(server.packages).toHaveLength(1);
    expect(server.packages[0].identifier).toBe(pkg.name);
    expect(server.packages[0].version).toBe(pkg.version);
  });

  it("keeps the description within the registry's 100 characters", () => {
    expect(server.description.length).toBeLessThanOrEqual(100);
  });
});
