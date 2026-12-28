import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { ENTITIES } from "../src/generated/entities.js";
import type { Invoice } from "../src/generated/entities.js";

const compatDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../compat");
// Absent in the public source repo (tenkeybridge-js): the yaml-backed check is monorepo-only.
const hasCompat = existsSync(compatDir);

describe("generated entities", () => {
  // 32 since #101 added Budget, the read-only entity synthesized from
  // BudgetSummaryReportQuery; 33 since wave 3 added InventoryAdjustment; 34 since Lane D added TaxPayment; 35 since PayrollItemWage; 36 since Paycheck.
  it("has exactly 36 live entities", () => {
    expect(Object.keys(ENTITIES)).toHaveLength(36);
  });

  it("derives accessor/urlPath consistently for every entity", () => {
    for (const [name, def] of Object.entries(ENTITIES)) {
      expect(def.name).toBe(name);
      expect(def.accessor).toBe(name.charAt(0).toLowerCase() + name.slice(1));
      expect(def.urlPath).toBe(name.toLowerCase());
      expect(["full", "partial", "none"]).toContain(def.read);
      expect(["full", "partial", "none"]).toContain(def.write);
      expect(typeof def.singleton).toBe("boolean");
    }
  });

  it("flags CompanyInfo and Preferences as singletons, and nothing else", () => {
    for (const [name, def] of Object.entries(ENTITIES)) {
      const expected = name === "CompanyInfo" || name === "Preferences";
      expect(def.singleton).toBe(expected);
    }
  });

  it("CompanyInfo and Preferences are both read-only (write: none)", () => {
    expect(ENTITIES.CompanyInfo.write).toBe("none");
    expect(ENTITIES.Preferences.write).toBe("none");
  });

  // #124: Batch and CDC are `verdict: live, group: platform` — live endpoints,
  // not entities. They must never reach the generated registry, or the client
  // grows accessors like `client.cDC.create()` over field names that are prose.
  // Asserted against the yaml rather than the count above, which someone could
  // bump from 31 to 33 and mask exactly this regression.
  it.skipIf(!hasCompat)("excludes every live group: platform endpoint", () => {
    const platform = readdirSync(compatDir)
      .filter((f) => f.endsWith(".yaml"))
      .map((f) => parse(readFileSync(join(compatDir, f), "utf8")))
      .filter((doc) => doc.group === "platform")
      .map((doc) => doc.entity);

    expect(platform).toEqual(expect.arrayContaining(["Batch", "CDC"]));
    for (const name of platform) {
      expect(Object.keys(ENTITIES)).not.toContain(name);
    }
  });
});

// Type-level only (never invoked at runtime, see client.test.ts for the
// pattern). Invoice accepts a realistic literal...
function _typeOnly_invoiceAcceptsRealisticLiteral(): Invoice {
  return {
    Id: "1",
    SyncToken: "0",
    CustomerRef: { value: "42", name: "Acme Co" },
    TxnDate: "2026-07-29",
    DocNumber: "1001",
    Line: [{ Amount: 100, DetailType: "SalesItemLineDetail" }],
    TotalAmt: 100,
    Balance: 0,
  };
}
void _typeOnly_invoiceAcceptsRealisticLiteral;

// ...and rejects a field the Invoice compat matrix never grants (verified
// against compat/invoice.yaml — DepartmentRef does not appear there at all).
function _typeOnly_invoiceRejectsUnsupportedField(): Invoice {
  return {
    // @ts-expect-error - DepartmentRef is not part of Invoice's compat matrix (compat/invoice.yaml)
    DepartmentRef: { value: "1" },
  };
}
void _typeOnly_invoiceRejectsUnsupportedField;
