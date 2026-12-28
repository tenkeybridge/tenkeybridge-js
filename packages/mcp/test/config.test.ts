import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { defaultTokenFile, loadConfig, persistRefreshToken, readStoredRefreshToken } from "../src/config.js";

const dirs: string[] = [];
function tmp(): string {
  const d = mkdtempSync(join(tmpdir(), "tkb-mcp-"));
  dirs.push(d);
  return d;
}
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe("loadConfig", () => {
  it("requires TKB_COMPANY_ID", () => {
    expect(() => loadConfig({})).toThrow(/TKB_COMPANY_ID is required/);
  });

  it("reads TKB_COMPANY_ID", () => {
    const c = loadConfig({ TKB_COMPANY_ID: "9130350000000000", TKB_ACCESS_TOKEN: "tok" });
    expect(c).toMatchObject({ companyId: "9130350000000000", auth: { accessToken: "tok" }, deprecations: [] });
  });

  it("still reads the deprecated TKB_REALM_ID, with a deprecation note", () => {
    const c = loadConfig({ TKB_REALM_ID: "9130350000000000", TKB_ACCESS_TOKEN: "tok" });
    expect(c.companyId).toBe("9130350000000000");
    expect(c.deprecations).toEqual(["TKB_REALM_ID is deprecated; set TKB_COMPANY_ID instead."]);
  });

  it("treats an empty TKB_COMPANY_ID as unset and falls back to TKB_REALM_ID", () => {
    const c = loadConfig({ TKB_COMPANY_ID: "", TKB_REALM_ID: "9130350000000000", TKB_ACCESS_TOKEN: "tok" });
    expect(c.companyId).toBe("9130350000000000");
    expect(c.deprecations).toEqual(["TKB_REALM_ID is deprecated; set TKB_COMPANY_ID instead."]);
  });

  it("throws when TKB_COMPANY_ID and TKB_REALM_ID disagree", () => {
    expect(() => loadConfig({ TKB_COMPANY_ID: "1", TKB_REALM_ID: "2", TKB_ACCESS_TOKEN: "t" })).toThrow(/disagree/);
  });

  it("keeps the token file name stable across the rename", () => {
    expect(defaultTokenFile("42")).toMatch(/\.tenkeybridge[\\/]mcp-tokens-42\.json$/);
  });

  it("accepts a static access token", () => {
    const c = loadConfig({ TKB_COMPANY_ID: "9130350000000000", TKB_ACCESS_TOKEN: "tok" });
    expect(c).toMatchObject({ companyId: "9130350000000000", auth: { accessToken: "tok" } });
    expect(c.tokenFile).toBeUndefined();
  });

  it("requires the full client-credentials trio", () => {
    expect(() =>
      loadConfig({ TKB_COMPANY_ID: "1", TKB_CLIENT_ID: "id", TKB_CLIENT_SECRET: "sec" }),
    ).toThrow(/TKB_REFRESH_TOKEN/);
  });

  it("builds client-credentials auth with a token file", () => {
    const file = join(tmp(), "tokens.json");
    const c = loadConfig({
      TKB_COMPANY_ID: "1",
      TKB_CLIENT_ID: "id",
      TKB_CLIENT_SECRET: "sec",
      TKB_REFRESH_TOKEN: "rt-env",
      TKB_TOKEN_FILE: file,
      TKB_BASE_URL: "https://staging.example",
    });
    expect(c.baseUrl).toBe("https://staging.example");
    expect(c.tokenFile).toBe(file);
    expect(c.auth).toMatchObject({ clientId: "id", clientSecret: "sec", refreshToken: "rt-env" });
  });

  it("prefers a stored (rotated) refresh token over the env one", () => {
    const file = join(tmp(), "tokens.json");
    persistRefreshToken(file, "rt-rotated");
    const c = loadConfig({
      TKB_COMPANY_ID: "1",
      TKB_CLIENT_ID: "id",
      TKB_CLIENT_SECRET: "sec",
      TKB_REFRESH_TOKEN: "rt-env",
      TKB_TOKEN_FILE: file,
    });
    expect(c.auth).toMatchObject({ refreshToken: "rt-rotated" });
  });

  it("defaults the token file under the home dir, keyed by company", () => {
    expect(defaultTokenFile("42")).toMatch(/\.tenkeybridge[\\/].*42.*\.json$/);
  });
});

describe("token persistence", () => {
  it("round-trips and creates parent dirs with tight modes", () => {
    const file = join(tmp(), "nested", "tokens.json");
    persistRefreshToken(file, "rt-1");
    expect(readStoredRefreshToken(file)).toBe("rt-1");
    expect(JSON.parse(readFileSync(file, "utf8")).refreshToken).toBe("rt-1");
    if (process.platform !== "win32") {
      expect(statSync(file).mode & 0o777).toBe(0o600);
    }
  });

  it("returns undefined for missing or malformed files", () => {
    expect(readStoredRefreshToken(join(tmp(), "nope.json"))).toBeUndefined();
  });
});
