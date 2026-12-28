// Hand-written shared types used by both the hand-written client surface and
// the generated entity interfaces (src/generated/entities.ts). Keep this
// file's shapes in sync with the gateway's wire contract — see
// apps/gateway/src/rest/routes.ts and packages/translation-core/src/errors.ts
// for the source of truth this mirrors.

/** A QBO-style reference: `{ value, name? }`. */
export interface Ref {
  value: string;
  name?: string;
}

export interface MetaData {
  CreateTime?: string;
  LastUpdatedTime?: string;
}

export interface PhysicalAddress {
  Id?: string;
  Line1?: string;
  Line2?: string;
  Line3?: string;
  Line4?: string;
  Line5?: string;
  City?: string;
  Country?: string;
  CountrySubDivisionCode?: string;
  PostalCode?: string;
  [k: string]: unknown;
}

export interface EmailAddress {
  Address?: string;
}

export interface TelephoneNumber {
  FreeFormNumber?: string;
}

export interface WebSiteAddress {
  URI?: string;
}

/** QBO's CustomerMemo-shaped ref: `{ value }` (no `name`). */
export interface MemoRef {
  value?: string;
}

export interface QboLine {
  Id?: string;
  DetailType?: string;
  Amount?: number;
  Description?: string;
  LineNum?: number;
  SalesItemLineDetail?: Record<string, unknown>;
  ItemBasedExpenseLineDetail?: Record<string, unknown>;
  AccountBasedExpenseLineDetail?: Record<string, unknown>;
  DiscountLineDetail?: Record<string, unknown>;
  GroupLineDetail?: Record<string, unknown>;
  DescriptionOnly?: Record<string, unknown>;
  [k: string]: unknown;
}

export interface TxnTaxDetail {
  TotalTax?: number;
  TxnTaxCodeRef?: Ref;
  TaxLine?: Array<{
    Amount?: number;
    TaxLineDetail?: {
      TaxRateRef?: Ref;
      TaxPercent?: number;
      [k: string]: unknown;
    };
    [k: string]: unknown;
  }>;
  [k: string]: unknown;
}

export interface CustomField {
  DefinitionId?: string;
  Name?: string;
  Type?: string;
  StringValue?: string;
  [k: string]: unknown;
}

export interface LinkedTxn {
  TxnId?: string;
  TxnType?: string;
}

/** Hours bucket of `Employee.PayrollInfo` (sick or vacation); hours are decimal numbers. */
export interface PayrollHours {
  HoursAvailable?: number;
  HoursAccrued?: number;
  HoursUsed?: number;
  MaximumHours?: number;
  AccrualPeriod?: string;
  AccrualStartDate?: string;
  IsResettingHoursEachNewYear?: boolean;
}

/**
 * `Employee.PayrollInfo` (a TenkeyBridge extension, read-only): Desktop's
 * EmployeePayrollInfo. Present only on a company file with payroll when the
 * integrated app may access personal data.
 */
export interface PayrollInfo {
  PayPeriod?: string;
  ClassRef?: Ref;
  /** One row per wage item; `RatePercent` instead of `Rate` for a percentage wage. */
  Earnings?: Array<{ PayrollItemRef?: Ref; Rate?: number; RatePercent?: number }>;
  UseTimeDataToCreatePaychecks?: string;
  SickHours?: PayrollHours;
  VacationHours?: PayrollHours;
}

/** Fields every generated entity interface carries via `extends QboEntityBase`. */
export interface QboEntityBase {
  Id?: string;
  SyncToken?: string;
  MetaData?: MetaData;
  domain?: string;
  sparse?: boolean;
}

// ---------------------------------------------------------------------------
// Fault shape — mirrors packages/translation-core/src/errors.ts exactly
// (QboFaultError / TkbFaultInfo / QboFault), since the gateway emits this
// shape on every error response (apps/gateway/src/rest/faults.ts).
// ---------------------------------------------------------------------------

export interface QboFaultError {
  Message: string;
  Detail: string;
  code: string;
  element?: string;
}

/** Restricted keys: an operation a rule can allow. */
export type AccessOperation = "read" | "create" | "update" | "delete" | "void" | "send";
export interface AccessRule { entity: string; ops: AccessOperation[] }
/**
 * What this credential may do, from `GET /entitlements` (TenkeyBridge
 * extension). `rules` is the OAuth app's allow-list; `companyRules`, when
 * present, narrows it further for this company (a call needs both).
 */
export interface AccessSummary {
  preset: "full" | "read_only" | "no_destructive" | "custom";
  canRead: boolean;
  canWrite: boolean;
  rules: AccessRule[];
  companyRules?: AccessRule[];
}

/**
 * Connection status of the company file, from `GET /connection` (TenkeyBridge
 * extension). An offline file is still a 200 with `online: false`.
 * `transport` is null when nothing is connected. For a Web Connector file,
 * `lastSeenAt` is the last stored check-in: it can be null or slightly behind
 * while `online` is true, so trust `online` over `lastSeenAt`.
 */
export interface ConnectionStatus {
  online: boolean;
  transport: "agent" | "qbwc" | "sandbox" | null;
  lastSeenAt: string | null;
}

export interface TkbHints {
  code: string;
  causes: string[];
  fixes: string[];
  docsUrl: string;
}

export interface QboFault {
  Fault: { Error: QboFaultError[]; type: "ValidationFault" | "SystemFault" | "AuthorizationFault" };
  time: string;
  tkb?: TkbHints;
}

// ---------------------------------------------------------------------------
// Query response — client-facing shape after unwrapping the wire envelope.
// ---------------------------------------------------------------------------

export interface QueryResult<T> {
  entities: T[];
  startPosition: number;
  maxResults: number;
  time: string;
}

/** Raw wire shape of GET /v3/company/:realmId/query. */
export interface RawQueryResponse {
  QueryResponse: Record<string, unknown> & {
    startPosition?: number;
    maxResults?: number;
  };
  time: string;
}

// ---------------------------------------------------------------------------
// OAuth2 token set — ms-epoch expiries computed at receipt from expires_in /
// x_refresh_token_expires_in (both delivered in seconds by the gateway).
// ---------------------------------------------------------------------------

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  tokenType: "bearer";
  expiresAt: number;
  refreshTokenExpiresAt: number;
  /** The Company ID the tokens were minted for (from the token response's `realmId`). */
  companyId?: string;
  /** @deprecated since 0.4.0 — same value as `companyId`. */
  realmId?: string;
}

/** A QBO-style report: `GET /reports/:name`. */
export interface ReportResponse {
  Header: Record<string, unknown>;
  Columns: { Column: unknown[] };
  Rows: { Row: unknown[] };
}

/** QuickBooks Desktop cleared status (a TenkeyBridge extension, `/clearedstatus`). `Reconciled` is set by QuickBooks and cannot be written. */
export type ClearedStatusValue = "Cleared" | "NotCleared" | "Pending";
/** The QBO entities whose cleared status can be read; a Transfer can be read but not set (QuickBooks refuses it). */
export type ClearedTxnType = "Purchase" | "Deposit" | "BillPayment" | "JournalEntry" | "Transfer";

export interface SetClearedStatusArgs {
  /** The Id of the transaction (what a read of the Purchase / Deposit / BillPayment / JournalEntry returned). */
  TxnId: string;
  /** A Line.Id to set that one line's account side (a bank or other balance sheet account other than A/R and A/P). Omit it to set the transaction's own bank side (a JournalEntry's first line). */
  LineId?: string | undefined;
  ClearedStatus: ClearedStatusValue;
  /** Optional, but send it with a requestid: a lost outcome can then be reconciled with a read. */
  TxnType?: Exclude<ClearedTxnType, "Transfer"> | undefined;
}

export interface SetClearedStatusResult {
  TxnId: string;
  LineId?: string;
  ClearedStatus: ClearedStatusValue;
  TxnType?: string;
}

export interface ClearedSplit {
  AccountRef: { value: string; name: string };
  Role: "Header" | "Line" | "From" | "To";
  /** The Line.Id to send as LineId (Role Line). */
  LineId?: string;
  ClearedStatus: string;
  Amount: number;
  /** True on the split a request without a LineId sets. */
  SetByTxnId?: true;
}

export interface ClearedStatusReadback {
  TxnId: string;
  TxnType: ClearedTxnType;
  TxnDate: string;
  Splits: ClearedSplit[];
}
