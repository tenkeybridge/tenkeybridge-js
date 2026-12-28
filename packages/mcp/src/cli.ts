import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { TenkeyBridgeClient, type EntityName, type QueryOptions, type TokenSet } from "@tenkeybridge/client";
import { loadConfig, persistRefreshToken } from "./config.js";
import { buildServer } from "./server.js";
import type { GatewayClient } from "./tools.js";

async function main(): Promise<void> {
  const config = loadConfig(process.env);

  for (const note of config.deprecations) console.error(`tenkeybridge-mcp: ${note}`);

  const client = new TenkeyBridgeClient({
    companyId: config.companyId,
    ...(config.baseUrl ? { baseUrl: config.baseUrl } : {}),
    auth:
      "accessToken" in config.auth
        ? config.auth
        : {
            ...config.auth,
            onTokensRefreshed: async (tokens: TokenSet) => {
              if (config.tokenFile) {
                try {
                  persistRefreshToken(config.tokenFile, tokens.refreshToken);
                } catch (err) {
                  console.error(`tenkeybridge-mcp: could not persist rotated token: ${String(err)}`);
                }
              }
            },
          },
  });

  // Compile-time seam check: GatewayClient.query (what buildServer relies on) must stay
  // assignable from the real client's query. If TenkeyBridgeClient.query is renamed or its
  // parameter shape changes, this line fails to compile — catching what the `as unknown`
  // cast below would otherwise let slip past typecheck and tests.
  const _seamCheck: (entity: EntityName, opts?: QueryOptions) => Promise<unknown> = client.query.bind(client);
  void _seamCheck;

  // Restricted keys: hide tools this credential cannot use. Best effort; an older
  // gateway or a failed lookup leaves every tool listed (the gateway enforces anyway).
  const access = await client.access().catch(() => undefined);
  const server = buildServer(client as unknown as GatewayClient, access);
  await server.connect(new StdioServerTransport());
  console.error(`tenkeybridge-mcp: serving company ${config.companyId}`);
}

main().catch((err: unknown) => {
  console.error(`tenkeybridge-mcp: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
