import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerResources } from "./resources.js";
import { registerTools, type GatewayClient } from "./tools.js";
import type { AccessSummary } from "./access.js";
import { PKG_VERSION } from "./version.js";

export const SERVER_NAME = "tenkeybridge";

/** `access`: from `client.access()`; omit (or undefined) to list every tool. */
export function buildServer(client: GatewayClient, access?: AccessSummary): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: PKG_VERSION });
  registerTools(server, client, access);
  registerResources(server);
  return server;
}
