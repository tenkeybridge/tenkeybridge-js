# Changelog

## 0.10.2 - 2026-12-29

### Added

- The entity catalog lists `Vendor.TermRef`, and the `Bill.DueDate` and `Bill.SalesTermRef` notes say when
  Desktop computes the due date from the terms.
- `server.json` and `mcpName` (`com.tenkeybridge/mcp`), so the server can be listed in the official MCP Registry.

## 0.10.1 - 2026-12-04

### Added

- `get_connection` tool: is the company file reachable right now (`online`, `transport`, `lastSeenAt`). No arguments,
  no QuickBooks round trip. Needs `@tenkeybridge/client` 0.10.1.

## 0.10.0 - 2026-12-03

### Added

- The six payroll reports (`PayrollTransactionDetail`, `PayrollItemDetail`, `PayrollTransactionsByPayee`,
  `PayrollReviewDetail`, `PayrollSummary`, `EmployeeEarningsSummary`) through `run_report`, with period params only.
- `TimeActivity.PayrollItemRef` and the read-only `PayrollItemWage` entity (wage payroll items) through the existing entity
  tools. Needs `@tenkeybridge/client` 0.10.0.
- The read-only `Paycheck` entity (payroll paycheck headers) and `Employee.PayrollInfo` through the existing entity tools.

## 0.9.0 - 2026-11-05

### Added

- Restricted keys. At start-up the server reads the credential's access (`client.access()`) and hides tools it cannot
  use: a read-only key does not see `create`, `update`, `delete`, `void` or `set_cleared_status`. With an older gateway
  or a failed lookup every tool stays listed. A refused call still returns `SCOPE_DENIED` with a do-not-retry hint.
  Needs `@tenkeybridge/client` 0.9.0.
- Allowed IP addresses. A call refused with `IP_NOT_ALLOWED` (the OAuth app only accepts certain server addresses)
  returns the fault with a hint to add this server's public address in the portal, and a do-not-retry note.

## 0.8.0 - 2026-10-26

### Added

- Tools `set_cleared_status` and `get_cleared_status` (QuickBooks Desktop cleared status on a check, deposit, bill
  payment check or journal entry; read-only for a transfer). Needs `@tenkeybridge/client` 0.8.0.

## 0.7.0 - 2026-10-20

### Changed

- `run_report` description lists the new params (`fiscal_year` for the budget reports, `report_date`,
  `start_moddate`/`end_moddate`) and the reports with required params (`MissingChecks` needs `account`, the two
  Job detail reports need `customer`).
- Tool catalog regenerated: 79 reports including Reports wave 4 and `ClassSales`.
- Requires `@tenkeybridge/client` 0.7.0.

## 0.6.0 - 2026-10-19

### Changed

- Tool catalog regenerated: multicurrency fields (`CurrencyRef`, `ExchangeRate`,
  home amounts), `CompanyCurrency` and `TaxRate` writes, `TaxPayment` reads, and
  the write gaps wave 2 entities and fields.
- The `void` tool lists the TenkeyBridge extensions (Bill, VendorCredit,
  Deposit, JournalEntry, InventoryAdjustment).
- Requires `@tenkeybridge/client` 0.6.0.

## 0.5.0 - 2026-10-13

### Added

- `run_report` tool: runs a QuickBooks Desktop report by QBO name with QBO-style
  params and returns the report JSON. The `query` tool now points Reports at it.
  Requires `@tenkeybridge/client` 0.5.0.

## 0.4.0 — 2026-10-01

### Changed

- **`TKB_COMPANY_ID` replaces `TKB_REALM_ID`.** The old variable still works
  (one stderr deprecation line); setting both to different values is an error.
  Stored refresh tokens keep the same file name, so nothing needs re-authorizing.
- Requires `@tenkeybridge/client` 0.4.0. Tool catalog paths read `{companyId}`.

## 0.3.0 — 2026-09-30

### Added

- `void` tool: voids an Invoice, SalesReceipt, Purchase or BillPayment by Id +
  SyncToken (`POST ?operation=void` through `@tenkeybridge/client` 0.3.0) and
  returns the post-void record. Other entities are rejected without a network call.
  Requires the gateway release with void support (#290/#292).

### Changed

- Depends on `@tenkeybridge/client` `^0.3.0` (adds `void()`, `isVoided()` and the
  `requestId` write option for QBO `requestid` idempotency).
