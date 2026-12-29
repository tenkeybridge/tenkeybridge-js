# Changelog

## 0.10.2 - 2026-12-29

### Added

- `Vendor.TermRef`: the vendor's default terms (Desktop `TermsRef`), on create, update and read.

## 0.10.1 - 2026-12-04

### Added

- `client.connection()` reads whether the company file is reachable from `GET /connection` (a TenkeyBridge
  extension, no QuickBooks round trip): `{ online, transport, lastSeenAt }`. An offline file answers
  `online: false`. New type `ConnectionStatus`. A `503 AGENT_OFFLINE` now carries `Retry-After: 60`, exposed as
  `err.retryAfterMs`.

## 0.10.0 - 2026-12-03

### Added

- Six payroll reports through `client.report()`: `PayrollTransactionDetail`, `PayrollItemDetail`,
  `PayrollTransactionsByPayee`, `PayrollReviewDetail`, `PayrollSummary`, `EmployeeEarningsSummary` (period params only). Their
  faults are `403 QB_PERSONAL_DATA_DENIED` and `422 PAYROLL_SUBSCRIPTION_REQUIRED`.
- `TimeActivity.PayrollItemRef` (a TenkeyBridge extension): the Desktop wage payroll item of a time entry, on create, update and
  read. QuickBooks refuses an entry without one for an employee who is set to "Use time data to create paychecks" (code `3180`).
  An update that leaves it out keeps the stored item; it cannot be cleared.
- `PayrollItemWage` (a TenkeyBridge extension, read-only): the company's wage payroll items (`Id`, `Name`, `Active`, `WageType`,
  `ExpenseAccountRef`), by id and by query.
- `Paycheck` (a TenkeyBridge extension, read-only): a payroll paycheck header (`Id`, `MetaData`, `TxnDate`, `DocNumber`,
  `EmployeeRef`, `BankAccountRef`, `NetPay`), by id and by query (`TxnDate`, `EmployeeRef` and `MetaData.LastUpdatedTime`
  filters run in QuickBooks). Pay stub lines come from the payroll reports. Needs a payroll subscription and the
  personal-data permission (`PAYROLL_SUBSCRIPTION_REQUIRED` / `QB_PERSONAL_DATA_DENIED` otherwise).
- `Employee.PayrollInfo` (read-only) and the `PayrollInfo` / `PayrollHours` types: pay period, earnings rates, time-data
  setting and sick and vacation hours, when QuickBooks returns them.

## 0.9.0 - 2026-11-05

### Added

- Restricted keys (a TenkeyBridge extension). `client.access()` reads what this credential may do from
  `GET /entitlements` (`preset`, `canRead`, `canWrite`, the app's `rules`, and `companyRules` when one company is
  limited further). It returns `undefined` against a gateway without restricted keys: treat that as full access.
- `ScopeDeniedError` (a subclass of `TenkeyBridgeApiError`) for `403 SCOPE_DENIED`: the call is outside what the
  OAuth app may do. `definitelyNotApplied` is always true (refused before QuickBooks) and the library never retries it.
  New types `AccessSummary`, `AccessRule`, `AccessOperation`.
- Allowed IP addresses (a TenkeyBridge extension). `IpNotAllowedError` (a subclass of `TenkeyBridgeApiError`) for
  `403 IP_NOT_ALLOWED` and for a token request the gateway refuses with `unauthorized_client` / `tkb_code
  IP_NOT_ALLOWED`: the OAuth app has an allow-list and this server is not on it. `definitelyNotApplied` is always true,
  the library never retries it, and a refused refresh does not loop (the refresh token is not used up, so fixing the
  list is enough). `TenkeyBridgeOAuthError` gains `tkbCode`. Re-authorizing does not help.

## 0.8.1 - 2026-10-28

### Fixed

- `OAuthClient.authorizeUrl()` now sets `realm_id`, which the gateway's authorize step requires. Pass it per call
  (`authorizeUrl({ state, realmId })`) or once in the constructor (`new OAuthClient({ ..., realmId })`); the per-call
  value wins. Optional, so callers that append `realm_id` themselves keep working.

## 0.8.0 - 2026-10-26

### Added

- `client.setClearedStatus({ TxnId, LineId?, ClearedStatus, TxnType? }, { requestId? })` and
  `client.getClearedStatus({ txnId, txnType })`: QuickBooks Desktop cleared status (`POST` / `GET /clearedstatus`,
  a TenkeyBridge extension; QBO has no equivalent). Works on a Purchase (check), Deposit, BillPayment (check) and
  JournalEntry; `TxnId` alone sets the transaction's own bank side, `LineId` sets one line's account side (a bank or
  other balance sheet account other than A/R and A/P). A Transfer cannot be cleared through qbXML (422
  `UNSUPPORTED_BY_DESKTOP`) but can be read back. The read-back is one extra bounded QuickBooks read.
- Exported types `ClearedStatusValue`, `ClearedTxnType`, `SetClearedStatusArgs`, `SetClearedStatusResult`,
  `ClearedSplit`, `ClearedStatusReadback`.

## 0.7.0 - 2026-10-20

### Added

- Reports: the gateway now serves 79 reports through `client.report()`. New since 0.6.0: Reports wave 4
  (BudgetOverview and BudgetVsActuals with `fiscal_year`, 17 Desktop extension reports, Job and Time reports,
  `MissingChecks` with a required `account`, `JobProfitabilityDetail` and `JobEstimatesVsActualsDetail` with a
  required `customer`) and `ClassSales` (income by class). Filters are enabled per report where proven live.
- Compatibility data and generated types regenerated for the new report rows. No client API change: the
  report name stays a plain string.

## 0.6.0 - 2026-10-19

### Added

- Multicurrency fields on the generated types: `CurrencyRef`, `ExchangeRate`
  and `HomeTotalAmt` / `HomeBalance` across the transaction and name entities
  (gateway Lane C, #354/#355).
- `CompanyCurrency` and `TaxRate` are writable (`write: "partial"`); `VendorCredit`
  is now full write. New read-only `TaxPayment` entity.
- `void()` on the TenkeyBridge void extensions: Bill, VendorCredit, Deposit,
  JournalEntry, InventoryAdjustment (`VoidableEntityName` widened). `isVoided()`
  reads `false` for voided JournalEntry and InventoryAdjustment; re-read the lines.
- QBO drop-in fields (#357): Customer `IsProject`; `ProjectRef`, `EmailStatus`, `PrintStatus`
  (not on Estimate) and `BillEmail` on the sales forms.
- Wave 2 item and sales-form fields (`DesktopItemType`, item group / assembly
  details, `DiscountPercent`, `RefundMethod`, and more).

### Fixed

- Capability rows in the compatibility data (`operation=void`, `query paging`,
  `keyed lookup`) no longer appear as bogus quoted properties on entity types.

## 0.5.0 - 2026-10-13

### Added

- `client.report(name, params?)`: runs a report (`GET /reports/:name`) and returns
  the QBO-style `{ Header, Columns, Rows }` (`ReportResponse`). Undefined params
  are dropped; numbers are stringified. Needs the gateway with Reports v3
  (48 reports; params include `account`, `account_type`, `transaction_type`,
  `start_moddate`/`end_moddate`, `columns`).

## 0.4.0 — 2026-10-01

### Changed

- **`companyId` replaces `realmId`.** `new TenkeyBridgeClient({ companyId, auth })`
  and `client.companyId`. TenkeyBridge calls QuickBooks' realmId the Company ID
  everywhere (portal, docs, errors). `realmId` still works in 0.4.x as a
  deprecated alias (same URLs); passing both with different values throws.
  `TokenSet` gains `companyId` (same value as the deprecated `realmId`).
- An empty company/realm id (`""`) now throws a `TypeError` at construction;
  previously it built `/v3/company//…` URLs.
- `resolveCompanyId()` is exported for wrappers that accept either name.

## 0.3.0 — 2026-09-30

### Added

- `requestId` write option: `create(payload, { requestId })`, `update(...)`,
  `delete(...)` send QuickBooks Online's `requestid` idempotency key, so a
  write retried after a 504 or dropped connection is answered from the original
  instead of applied twice. Requires the gateway release that ships `requestid`
  support; deploy together. See the "Safe retries" guide.
- `definitelyNotApplied` is `true` for 422 `REQUESTID_BODY_MISMATCH`.
- `void({ Id, SyncToken })` on `invoice`, `salesReceipt`, `purchase` and
  `billPayment` (`POST ?operation=void`); resolves to the post-void record.
  Accepts `{ requestId }` like `create`/`update`/`delete`.
  Driven by a new `voidable` flag on the generated `ENTITIES` registry (and a
  `VoidableEntityName` type), derived from the `operation=void` entry in
  `compat/*.yaml`. Requires the gateway release with void support (#290/#292).
- `isVoided(txn)`: true only when `TotalAmt` is `0` and `PrivateNote` starts
  with `VOID:` (what QuickBooks Desktop writes on a void). A positive signal
  only; `false` does not prove a record is live.

## 0.2.0 — 2026-09-29

### Added

- `TenkeyBridgeApiError.retryAfter` (raw `Retry-After` header) and
  `retryAfterMs` (parsed from delta-seconds or HTTP-date; `undefined` if absent
  or invalid). No automatic retries are performed.
- `TenkeyBridgeApiError.definitelyNotApplied`: `true` only for outcomes where
  the request was certainly not executed (400/401/402/403/429, 502
  `QB_COMPANY_FILE_UNAVAILABLE`, 503 `AGENT_OFFLINE`). Requires the gateway
  release that raises `AGENT_OFFLINE` only before dispatch and reports a
  request lost mid-flight as 504 `AGENT_TIMEOUT` (#287); deploy together.
- `parseRetryAfter(value, now?)` helper.
- `qboString(value)`: builds a quoted, backslash-escaped string literal for
  `where` clauses (`O'Brien` becomes `'O\'Brien'`). Requires the gateway
  release whose query parser accepts `\'` and `\\`; deploy together.
