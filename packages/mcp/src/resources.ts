import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CATALOG } from "./generated/catalog.js";
import { catalogSummary, resolveCatalog } from "./catalog.js";

export function registerResources(server: McpServer): void {
  server.registerResource(
    "compat-catalog",
    "compat://catalog",
    {
      title: "TenkeyBridge compatibility catalog",
      description:
        "Per-entity support summary (verdict, read/write level, headline). Read compat://entity/{name} for field-level detail before create/update calls.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        { uri: uri.href, mimeType: "application/json", text: JSON.stringify(catalogSummary(), null, 2) },
      ],
    }),
  );

  server.registerResource(
    "compat-entity",
    new ResourceTemplate("compat://entity/{name}", {
      list: () => ({
        resources: Object.values(CATALOG).map((entry) => ({
          uri: `compat://entity/${entry.entity.toLowerCase()}`,
          name: `${entry.entity} compatibility`,
          mimeType: "application/json",
        })),
      }),
    }),
    {
      title: "Entity compatibility detail",
      description: "Full field-level support, unsupported cases, and workarounds for one entity.",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const entry = resolveCatalog(String(variables.name));
      if (!entry) {
        throw new Error(`No compatibility entry for "${String(variables.name)}" — read compat://catalog for the list.`);
      }
      return {
        contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(entry, null, 2) }],
      };
    },
  );
}
