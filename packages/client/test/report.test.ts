import { describe, it, expect } from "vitest";
import { TenkeyBridgeClient } from "../src/index.js";
import { createFakeFetch, jsonResponse } from "./helpers/fakeFetch.js";

describe("client.report", () => {
  it("GETs /reports/:name with the params as a query string", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, { Header: { ReportName: "ProfitAndLoss" }, Columns: { Column: [] }, Rows: { Row: [] } }));
    const c = new TenkeyBridgeClient({ companyId: "123", auth: { accessToken: "t" }, fetch: fake.fetch, baseUrl: "https://api.example.test" });
    const r = await c.report("ProfitAndLoss", { start_date: "2026-01-01", end_date: "2026-03-31", skip: undefined });
    expect(r.Header.ReportName).toBe("ProfitAndLoss");
    const req = fake.requests[0]!;
    expect(req.method).toBe("GET");
    expect(req.url).toBe("https://api.example.test/v3/company/123/reports/ProfitAndLoss?start_date=2026-01-01&end_date=2026-03-31");
  });

  it("stringifies numbers and works with no params", async () => {
    const fake = createFakeFetch();
    fake.queue(jsonResponse(200, { Header: {}, Columns: { Column: [] }, Rows: { Row: [] } }));
    fake.queue(jsonResponse(200, { Header: {}, Columns: { Column: [] }, Rows: { Row: [] } }));
    const c = new TenkeyBridgeClient({ companyId: "123", auth: { accessToken: "t" }, fetch: fake.fetch, baseUrl: "https://api.example.test" });
    await c.report("TransactionList", { account: 42 });
    await c.report("CashFlow");
    expect(fake.requests[0]!.url).toContain("/reports/TransactionList?account=42");
    expect(fake.requests[1]!.url).toBe("https://api.example.test/v3/company/123/reports/CashFlow");
  });
});
