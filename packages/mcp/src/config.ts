import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export type McpAuth =
  | { accessToken: string }
  | { clientId: string; clientSecret: string; refreshToken: string };

export interface McpConfig {
  companyId: string;
  baseUrl?: string;
  auth: McpAuth;
  tokenFile?: string;
  /** Human-readable notes the CLI prints to stderr (deprecated env vars). */
  deprecations: string[];
}

const PORTAL_URL = "https://api.tenkeybridge.com/portal";

export function defaultTokenFile(companyId: string): string {
  return join(homedir(), ".tenkeybridge", `mcp-tokens-${companyId}.json`);
}

export function loadConfig(env: Record<string, string | undefined>): McpConfig {
  const fromNew = env.TKB_COMPANY_ID;
  const fromOld = env.TKB_REALM_ID;
  // An empty value counts as unset (e.g. `TKB_COMPANY_ID=` in an env template).
  if (fromNew && fromOld && fromNew !== fromOld) {
    throw new Error("TKB_COMPANY_ID and TKB_REALM_ID (deprecated) disagree — set TKB_COMPANY_ID only.");
  }
  const companyId = fromNew || fromOld;
  if (!companyId) {
    throw new Error(
      `TKB_COMPANY_ID is required — the Company ID of the connected QuickBooks company file (shown in the portal: ${PORTAL_URL}).`,
    );
  }
  const deprecations = !fromNew && fromOld ? ["TKB_REALM_ID is deprecated; set TKB_COMPANY_ID instead."] : [];
  const baseUrl = env.TKB_BASE_URL;

  if (env.TKB_ACCESS_TOKEN) {
    return { companyId, deprecations, ...(baseUrl ? { baseUrl } : {}), auth: { accessToken: env.TKB_ACCESS_TOKEN } };
  }

  const clientId = env.TKB_CLIENT_ID;
  const clientSecret = env.TKB_CLIENT_SECRET;
  const refreshToken = env.TKB_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    const missing = [
      !clientId && "TKB_CLIENT_ID",
      !clientSecret && "TKB_CLIENT_SECRET",
      !refreshToken && "TKB_REFRESH_TOKEN",
    ].filter(Boolean).join(", ");
    throw new Error(
      `Missing ${missing}. Set either TKB_ACCESS_TOKEN, or all of TKB_CLIENT_ID + TKB_CLIENT_SECRET + TKB_REFRESH_TOKEN (create an OAuth app in the portal: ${PORTAL_URL}).`,
    );
  }

  const tokenFile = env.TKB_TOKEN_FILE ?? defaultTokenFile(companyId);
  const stored = readStoredRefreshToken(tokenFile);
  return {
    companyId,
    deprecations,
    ...(baseUrl ? { baseUrl } : {}),
    tokenFile,
    auth: { clientId, clientSecret, refreshToken: stored ?? refreshToken },
  };
}

export function readStoredRefreshToken(file: string): string | undefined {
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { refreshToken?: unknown };
    return typeof parsed.refreshToken === "string" ? parsed.refreshToken : undefined;
  } catch {
    return undefined;
  }
}

export function persistRefreshToken(file: string, refreshToken: string): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${JSON.stringify({ refreshToken, updatedAt: new Date().toISOString() })}\n`, {
    mode: 0o600,
  });
}
