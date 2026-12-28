import { describe, it, expect } from "vitest";
import { TenkeyBridgeApiError, parseRetryAfter } from "../src/errors.js";
import { qboString } from "../src/query.js";
import { jsonResponse } from "./helpers/fakeFetch.js";

const fault = (code: string, message = "m") => ({
  Fault: { Error: [{ Message: message, Detail: message, code }], type: "SystemFault" },
  time: "t",
});

describe("parseRetryAfter", () => {
  const now = Date.parse("2026-09-29T12:00:00Z");
  it("parses delta-seconds", () => expect(parseRetryAfter("30", now)).toBe(30_000));
  it("parses zero", () => expect(parseRetryAfter("0", now)).toBe(0));
  it("parses HTTP-date", () =>
    expect(parseRetryAfter("Tue, 29 Sep 2026 12:01:00 GMT", now)).toBe(60_000));
  it("parses RFC 850 and asctime", () => {
    expect(parseRetryAfter("Tuesday, 29-Sep-26 12:00:30 GMT", now)).toBe(30_000);
    expect(parseRetryAfter("Tue Sep 29 12:00:10 2026", now)).toBeGreaterThanOrEqual(0);
  });
  it("clamps past dates to 0", () =>
    expect(parseRetryAfter("Tue, 29 Sep 2026 11:00:00 GMT", now)).toBe(0));
  it("returns undefined for absent/invalid", () => {
    expect(parseRetryAfter(null, now)).toBeUndefined();
    expect(parseRetryAfter("", now)).toBeUndefined();
    expect(parseRetryAfter("soon", now)).toBeUndefined();
    expect(parseRetryAfter("-5", now)).toBeUndefined();
    expect(parseRetryAfter("1.5", now)).toBeUndefined();
    expect(parseRetryAfter("12abc", now)).toBeUndefined();
    expect(parseRetryAfter("1 foo", now)).toBeUndefined();
    expect(parseRetryAfter("Sep 29 2026", now)).toBeUndefined();
  });
});

describe("TenkeyBridgeApiError Retry-After + classification", () => {
  it("exposes retryAfter and retryAfterMs from a 429", async () => {
    const res = jsonResponse(429, fault("RATE_LIMITED"), { "Retry-After": "12" });
    const err = await TenkeyBridgeApiError.fromResponse(res);
    expect(err.retryAfter).toBe("12");
    expect(err.retryAfterMs).toBe(12_000);
  });
  it("exposes retryAfterMs of 60000 from a 503 AGENT_OFFLINE", async () => {
    const res = jsonResponse(503, fault("AGENT_OFFLINE"), { "Retry-After": "60" });
    const err = await TenkeyBridgeApiError.fromResponse(res);
    expect(err.status).toBe(503);
    expect(err.retryAfterMs).toBe(60_000);
  });
  it("leaves them undefined when the header is absent", async () => {
    const err = await TenkeyBridgeApiError.fromResponse(jsonResponse(500, fault("INTERNAL_ERROR")));
    expect(err.retryAfter).toBeUndefined();
    expect(err.retryAfterMs).toBeUndefined();
  });
  it("keeps raw retryAfter but undefined ms when invalid", async () => {
    const res = jsonResponse(503, fault("AGENT_OFFLINE"), { "Retry-After": "later" });
    const err = await TenkeyBridgeApiError.fromResponse(res);
    expect(err.retryAfter).toBe("later");
    expect(err.retryAfterMs).toBeUndefined();
  });

  const cases: [number, string, string, boolean][] = [
    [400, "2010", "bad", true],
    [401, "AUTH", "x", true],
    [402, "SUBSCRIPTION_REQUIRED", "x", true],
    [403, "FORBIDDEN", "x", true],
    [429, "RATE_LIMITED", "x", true],
    [503, "AGENT_OFFLINE", "x", true],
    [503, "OTHER", "x", false],
    [502, "AGENT_EXECUTION_ERROR", "Different file. (QB_COMPANY_FILE_UNAVAILABLE)", true],
    [502, "AGENT_EXECUTION_ERROR", "QuickBooks could not execute the request.", false],
    [504, "AGENT_TIMEOUT", "x", false],
    [500, "INTERNAL_ERROR", "x", false],
  ];
  it.each(cases)("status %i %s -> definitelyNotApplied=%s", async (status, code, msg, expected) => {
    const err = await TenkeyBridgeApiError.fromResponse(jsonResponse(status, fault(code, msg)));
    expect(err.definitelyNotApplied).toBe(expected);
  });
  it("is false for a non-JSON 502", async () => {
    const err = await TenkeyBridgeApiError.fromResponse(new Response("bad gateway", { status: 502 }));
    expect(err.definitelyNotApplied).toBe(false);
  });
});

describe("qboString", () => {
  it("quotes plain strings", () => expect(qboString("abc")).toBe("'abc'"));
  it("escapes single quotes", () => expect(qboString("O'Brien")).toBe("'O\\'Brien'"));
  it("escapes backslashes", () => expect(qboString("a\\b")).toBe("'a\\\\b'"));
  it("escapes both together", () => expect(qboString("\\'")).toBe("'\\\\\\''"));
  it("handles empty", () => expect(qboString("")).toBe("''"));
});
