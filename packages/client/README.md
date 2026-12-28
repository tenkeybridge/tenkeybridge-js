# @tenkeybridge/client

**Typed Node.js client for [TenkeyBridge](https://tenkeybridge.com), the QuickBooks Online-compatible REST API for QuickBooks Desktop & Enterprise.**

TenkeyBridge exposes QuickBooks Desktop (and Enterprise) company files through the same
REST shape as the QuickBooks Online Accounting API: same OAuth 2.0 code flow, same
`/v3/company/{companyId}/...` paths, same JSON entities, same `Fault` errors. If you
already have a QBO integration, you don't need this package at all: swap your base URL
to `https://api.tenkeybridge.com` and your existing stack keeps working.

This client is for everyone else: a thin, dependency-free, fully typed wrapper around
that surface, with OAuth token management built in.

Docs: [docs.tenkeybridge.com/guide/npm-client](https://docs.tenkeybridge.com/guide/npm-client.html)
&middot; Compatibility matrix: [docs.tenkeybridge.com/compatibility](https://docs.tenkeybridge.com/compatibility/)

- **Typed against reality.** The per-entity types and helpers are generated from
  TenkeyBridge's [compatibility matrix](https://docs.tenkeybridge.com/compatibility/),
  the same machine-checked catalog that gates the server. The client can't claim an
  entity, operation, or field the API doesn't actually support: read-only entities have
  no `create`, and fields Desktop can't honor aren't in the types.
- **Token management with rotation grace.** Refresh tokens rotate on every refresh
  (like Intuit's). The built-in `TokenManager` auto-refreshes ahead of expiry,
  single-flights concurrent refreshes, persists new tokens through a callback, and
  recovers from concurrent-refresh races using the gateway's rotation grace window.
- **Zero dependencies.** Node 18.17+, built on global `fetch`. ESM and CJS.

## Install

```sh
npm install @tenkeybridge/client
```

Create an OAuth client in the [developer portal](https://api.tenkeybridge.com/portal).
Every account includes a free sandbox company, so you can try the client without
QuickBooks. See [Authentication](https://docs.tenkeybridge.com/guide/authentication).

## Quickstart

```ts
import { TenkeyBridgeClient } from "@tenkeybridge/client";

const client = new TenkeyBridgeClient({
  companyId: process.env.TKB_COMPANY_ID!,
  auth: {
    clientId: process.env.TKB_CLIENT_ID!,
    clientSecret: process.env.TKB_CLIENT_SECRET!,
    refreshToken: process.env.TKB_REFRESH_TOKEN!,
    // Refresh tokens rotate: persist the new pair whenever it changes.
    onTokensRefreshed: async (tokens) => saveTokens(tokens),
  },
});

// Reads: straight out of your QuickBooks Desktop company file
const { entities: customers } = await client.customer.query({ maxResults: 10 });
const invoice = await client.invoice.get("2FBE8-1071508936");

// Writes: same JSON you'd send to QuickBooks Online
const created = await client.invoice.create({
  CustomerRef: { value: customers[0]!.Id! },
  Line: [
    {
      DetailType: "SalesItemLineDetail",
      Amount: 100,
      SalesItemLineDetail: { ItemRef: { value: "42" }, Qty: 2 },
    },
  ],
});

// Updates are sparse: send Id + the fields you're changing, nothing else is touched
await client.invoice.update({ Id: created.Id!, DocNumber: "INV-1042" });
```

`realmId` is still accepted as a deprecated alias of `companyId` in 0.4.x.

Already have an access token? Pass it directly:

```ts
const client = new TenkeyBridgeClient({
  companyId,
  auth: { accessToken },
});
```

## OAuth 2.0 (same flow as QuickBooks Online)

```ts
import { OAuthClient } from "@tenkeybridge/client";

const oauth = new OAuthClient({
  clientId,
  clientSecret,
  redirectUri: "https://yourapp.example/callback",
});

// 1. Send the user to consent (realmId = the company being connected; required)
const url = oauth.authorizeUrl({ state, realmId });

// 2. Exchange the code from your callback
const tokens = await oauth.exchangeCode({ code });
// tokens.companyId identifies the connected company file

// 3. Refresh later (rotates the refresh token: persist the new one)
const fresh = await oauth.refresh(tokens.refreshToken);

// 4. Disconnect
await oauth.revoke(fresh.refreshToken);
```

Refresh rotation is **soft**: after a rotation the previous refresh token stays valid
for a short grace window and returns a fresh, independently valid pair, so two
processes racing on the same stored token both recover. `TokenManager` (used
internally by `TenkeyBridgeClient`, also exported) handles this for you.

## Queries

The gateway speaks the QBO query language: `SELECT * FROM <Entity>` with `AND`-joined
`WHERE` conditions (`=`, `!=`, `<`, `>`, `<=`, `>=`, `IN`, `LIKE`; no `OR`), `STARTPOSITION`,
and `MAXRESULTS`. `ORDERBY`, `COUNT(*)` and column lists are supported by the gateway too;
send those as a raw query string. Which conditions QuickBooks filters itself (fast) and
which the gateway applies after fetching (capped at 5,000 records) is documented under
[Query support](https://docs.tenkeybridge.com/guide/concepts#query-support):

```ts
// Structured
const page = await client.query("Invoice", {
  where: "TxnDate >= '2026-01-01'",
  maxResults: 100,
});

// Auto-pagination
for await (const customer of client.customer.queryAll()) {
  console.log(customer.DisplayName);
}

// Or raw, if you're porting existing QBO query strings
const wire = await client.rawQuery("select * from Customer maxresults 5");
```

### Values in `where`

`where` is a raw string, so user-supplied values must be escaped. `qboString()`
returns a quoted literal with `\` and `'` backslash-escaped (`O'Brien` becomes
`'O\'Brien'`):

```ts
import { qboString } from "@tenkeybridge/client";

const page = await client.query("Customer", {
  where: `DisplayName = ${qboString(name)}`,
});
```

The escapes need the matching gateway change (its query parser accepting `\'`
and `\\`), which deploys together with this client release; an older gateway
rejects `\'` as an unsupported query, and would take a lone `\` literally.
Upgrade the gateway before (or together with) using `qboString` on values that may contain quotes or backslashes. Plain `where` strings keep working unchanged.

## Reports

`client.report(name, params?)` runs a report and returns the QBO-style
`{ Header, Columns, Rows }`. Params use QBO names; undefined values are dropped:

```ts
const pnl = await client.report("ProfitAndLoss", {
  start_date: "2026-01-01",
  end_date: "2026-03-31",
  summarize_column_by: "Month",
});
```

90 reports are served (QBO names plus Desktop extension reports). A few take
different params: `BudgetOverview` and `BudgetVsActuals` take `fiscal_year` instead of
dates, `MissingChecks` requires `account`, and `JobProfitabilityDetail` and
`JobEstimatesVsActualsDetail` require `customer`. `ClassSales` returns income by class. The payroll reports (`PayrollSummary` and five more) take a period only.
Which reports exist and which params each takes is in the
[compatibility matrix](https://docs.tenkeybridge.com/compatibility/).

## Errors

Every API error is a QBO-style `Fault`, thrown as `TenkeyBridgeApiError`. On top of the
QBO shape, TenkeyBridge faults carry a `tkb` block with the stable error code, likely
causes, concrete fixes, and a docs link:

```ts
import { TenkeyBridgeApiError } from "@tenkeybridge/client";

try {
  await client.invoice.create(inv);
} catch (err) {
  if (err instanceof TenkeyBridgeApiError) {
    console.error(err.status, err.code, err.message);
    console.error(err.tkb?.fixes);   // what to change
    console.error(err.tkb?.docsUrl); // where it's documented
  }
}
```

### Rate limits and retry guidance

The client never retries for you. On a 429 the gateway sends `Retry-After`,
exposed as `err.retryAfter` (raw header) and `err.retryAfterMs` (parsed from
delta-seconds or HTTP-date; `undefined` if absent or invalid).

`err.definitelyNotApplied` is `true` only when the request was certainly not
executed (400, 401, 402, 403, 429, 503 `AGENT_OFFLINE`, 502
`QB_COMPANY_FILE_UNAVAILABLE`). When it is `false` (for example a 504 timeout,
another 503, or another 502), a write may have landed: query for the record before
retrying. The gateway raises `AGENT_OFFLINE` only before sending; a request lost
mid-flight (the connection dropped or the gateway restarted) is a 504
`AGENT_TIMEOUT`. A `true` value is not advice to retry as-is; a 400 needs a corrected
request.

```ts
if (err instanceof TenkeyBridgeApiError && err.status === 429) {
  await sleep(err.retryAfterMs ?? 1000);
}
```

## What's supported

36 entities are live today, among them Customer, Invoice, Item, Payment, Bill, Vendor,
SalesReceipt, Estimate, CreditMemo, PurchaseOrder, RefundReceipt, JournalEntry,
Deposit, Transfer, BillPayment, VendorCredit, Account, CompanyInfo and Budget, each
with field-level support documented honestly, including the exact fix for anything
marked partial.

The full, generated, field-by-field matrix:
**[docs.tenkeybridge.com/compatibility](https://docs.tenkeybridge.com/compatibility/)**

When QuickBooks Desktop genuinely can't do something, you get a stable, versioned
error code, never a silent difference. See
[error codes](https://docs.tenkeybridge.com/reference/error-codes).

## Docs

- [Quickstart](https://docs.tenkeybridge.com/guide/quickstart)
- [Authentication (OAuth 2.0)](https://docs.tenkeybridge.com/guide/authentication)
- [IDs, SyncToken & sparse updates](https://docs.tenkeybridge.com/guide/concepts)
- [Entity compatibility matrix](https://docs.tenkeybridge.com/compatibility/)
- [Connect QuickBooks (Web Connector)](https://docs.tenkeybridge.com/guide/web-connector)

## License

MIT © Empire Innovations. The client is open source; it talks to the hosted
TenkeyBridge gateway.

---

TenkeyBridge is an independent product and is **not affiliated with, endorsed by, or
sponsored by Intuit Inc.** QuickBooks, QuickBooks Online, and QuickBooks Desktop are
trademarks of Intuit Inc., used here only to describe compatibility.
