# TenkeyBridge for JavaScript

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

## Working on the code

```sh
npm install
npm run build
npm test
```

Node 18.17 or later.

## Questions, bugs and changes

This repository is a mirror. The packages are developed in TenkeyBridge's main repository and copied here at each release, so pull requests cannot be merged here directly. Send bug reports, questions and patches to <hello@tenkeybridge.com> and we will carry them over.

## License

MIT
