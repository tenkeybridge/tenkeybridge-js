import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../src/generated/catalog.js";

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
// The public source repo (tenkeybridge-js) ships the generated catalog without
// compat/*.yaml or the generator, so the drift gate only runs in the monorepo.
const hasCompat = existsSync(join(pkgRoot, "..", "..", "compat"));

describe("generated catalog", () => {
  it("contains live entities with their support flags", () => {
    expect(CATALOG.Invoice).toMatchObject({ entity: "Invoice", verdict: "live" });
    expect(CATALOG.Account!.fields.length).toBeGreaterThan(0);
  });

  it("keeps gap entities so agents learn honestly", () => {
    expect(CATALOG.Attachable!.verdict).toBe("gap");
    expect(CATALOG.Attachable!.unsupported.length).toBeGreaterThan(0);
    expect(CATALOG.Attachable!.unsupported[0]!.error).toBe("UNSUPPORTED_BY_DESKTOP");
  });

  it.skipIf(!hasCompat)("is in sync with compat/*.yaml (drift gate)", () => {
    execFileSync("node", ["scripts/gen-catalog.mjs", "--check"], { cwd: pkgRoot });
  });
});
