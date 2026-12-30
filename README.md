# TenkeyBridge for JavaScript

[![TenkeyBridge MCP server](https://glama.ai/mcp/servers/tenkeybridge/tenkeybridge-js/badges/score.svg)](https://glama.ai/mcp/servers/tenkeybridge/tenkeybridge-js)

[TenkeyBridge](https://tenkeybridge.com) gives QuickBooks Desktop and Enterprise the same REST API as QuickBooks Online. This repository holds the source of its two npm packages.

| Package | What it is | Install |
| --- | --- | --- |
| [`@tenkeybridge/mcp`](packages/mcp) | MCP server that puts QuickBooks Desktop in front of AI tools: query, read, create, update, delete and void records, run reports, and check which fields are supported before calling. | `npx -y @tenkeybridge/mcp` |
| [`@tenkeybridge/client`](packages/client) | Typed Node.js client for the API, with OAuth, token refresh, queries, reports and structured errors. | `npm install @tenkeybridge/client` |

## Try it

Every TenkeyBridge account includes a free sandbox company, so you can try both packages without QuickBooks. Sign up at <https://api.tenkeybridge.com/portal>, then follow the [quickstart](https://docs.tenkeybridge.com/guide/quickstart).

Real company files connect through the QuickBooks Web Connector (nothing to install, works on hosted desktops) or the TenkeyBridge Windows agent.

- Docs: <https://docs.tenkeybridge.com>
- What is supported, per entity and field: <https://docs.tenkeybridge.com/compatibility/>

## Run the MCP server in Docker

```sh
docker build -t tenkeybridge-mcp .
docker run -i --rm -v tenkeybridge-tokens:/home/node/.tenkeybridge \
  -e TKB_COMPANY_ID -e TKB_CLIENT_ID -e TKB_CLIENT_SECRET -e TKB_REFRESH_TOKEN \
  tenkeybridge-mcp
```

Keep the volume: every token refresh returns a new refresh token, and the server stores the latest one there. The variables are described in the [MCP server README](packages/mcp#environment).

## Listed on Glama

The MCP server has a [page on Glama](https://glama.ai/mcp/servers/tenkeybridge/tenkeybridge-js), where you can browse its tools, see its quality score and try it online with the [MCP Inspector](https://glama.ai/mcp/inspector) before installing.

## Working on the code

```sh
npm install
npm run build
npm test
```

Node 18.17 or later.

## Questions, bugs and changes

This repository is a mirror. The packages are developed in TenkeyBridge's main repository and copied here at each release, so pull requests cannot be merged here directly. Send bug reports, questions and patches to <hello@tenkeybridge.com> and we will carry them over.

## Security

Report a security problem to <hello@tenkeybridge.com>. Please do not put the details anywhere public first.

## License

MIT
