# @tenkeybridge/mcp

**MCP server for [TenkeyBridge](https://tenkeybridge.com): give AI agents QuickBooks
Desktop & Enterprise through the QuickBooks Online-compatible REST API.**

Ten tools: `query`, `get`, `create`, `update`, `delete`, `void` (Invoice, SalesReceipt, Purchase, BillPayment), `run_report` (QBO-style reports), `get_connection` (is the file online), and `set_cleared_status` / `get_cleared_status` (QuickBooks Desktop cleared status), over the live API, plus a
compatibility-catalog resource (`compat://catalog`, `compat://entity/{name}`) so agents
can check entity and field support *before* calling instead of learning by 400. Errors
come back structured (`status`, `code`, `fixes`, `docsUrl`) for self-correction.

## Setup

Create an OAuth client and connect your company file in the
[developer portal](https://api.tenkeybridge.com/portal), then add the server to your
MCP host config (Claude Code / Claude Desktop shown; any MCP client works). The portal
issues the client id/secret; the refresh token comes from the OAuth code flow; see the
[Authentication guide](https://docs.tenkeybridge.com/guide/authentication). Every account
includes a free sandbox company, so you can try the server without QuickBooks.

```json
{
  "mcpServers": {
    "tenkeybridge": {
      "command": "npx",
      "args": ["-y", "@tenkeybridge/mcp"],
      "env": {
        "TKB_COMPANY_ID": "9130350000000000",
        "TKB_CLIENT_ID": "tkb-ci-example",
        "TKB_CLIENT_SECRET": "…",
        "TKB_REFRESH_TOKEN": "…"
      }
    }
  }
}
```

Refresh tokens rotate; the server persists the newest pair to
`~/.tenkeybridge/mcp-tokens-<companyId>.json` (override with `TKB_TOKEN_FILE`) and picks
it up on restart. Alternatives: a static `TKB_ACCESS_TOKEN`, and `TKB_BASE_URL` to
point at a non-production gateway.

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `TKB_COMPANY_ID` | yes | Company ID of the connected company file (shown in the portal). `TKB_REALM_ID` still works as a deprecated alias. |
| `TKB_CLIENT_ID` / `TKB_CLIENT_SECRET` / `TKB_REFRESH_TOKEN` | yes* | OAuth client id/secret from the portal, plus a refresh token from the OAuth code flow (see the [Authentication guide](https://docs.tenkeybridge.com/guide/authentication)). |
| `TKB_ACCESS_TOKEN` | yes* | Static token alternative to the trio above. |
| `TKB_TOKEN_FILE` | no | Where rotated refresh tokens are persisted. |
| `TKB_BASE_URL` | no | Gateway override (default `https://api.tenkeybridge.com`). |

\* one of the two auth shapes is required.

Docs: [docs.tenkeybridge.com](https://docs.tenkeybridge.com) · Compatibility matrix:
[docs.tenkeybridge.com/compatibility](https://docs.tenkeybridge.com/compatibility/)
