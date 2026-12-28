export {
  TenkeyBridgeClient,
  DEFAULT_BASE_URL,
  type TenkeyBridgeClientOptions,
  type StaticTokenAuth,
  type ClientCredentialsAuth,
  type QueryOptions,
  type ClientAccessors,
  type EntityReadAccessor,
  type SingletonReadAccessor,
  type EntityWriteAccessor,
  type WriteOptions,
  type FullEntityAccessor,
  type EntityVoidAccessor,
} from "./client.js";

export { OAuthClient, type OAuthClientOptions, type AuthorizeUrlOptions, type ExchangeCodeOptions } from "./oauth.js";

export { resolveCompanyId } from "./companyId.js";

export { TokenManager, type TokenManagerOptions } from "./tokens.js";

export { TenkeyBridgeApiError, ScopeDeniedError, SCOPE_DENIED_CODE, IpNotAllowedError, IP_NOT_ALLOWED_CODE, TenkeyBridgeOAuthError, parseRetryAfter } from "./errors.js";

export { qboString } from "./query.js";

export { isVoided } from "./void.js";

export type {
  AccessSummary,
  ConnectionStatus,
  AccessOperation,
  AccessRule,
  Ref,
  MetaData,
  PhysicalAddress,
  EmailAddress,
  TelephoneNumber,
  WebSiteAddress,
  MemoRef,
  QboLine,
  TxnTaxDetail,
  CustomField,
  LinkedTxn,
  PayrollHours,
  PayrollInfo,
  QboEntityBase,
  QboFault,
  QboFaultError,
  TkbHints,
  QueryResult,
  RawQueryResponse,
  ReportResponse,
  TokenSet,
  ClearedStatusValue,
  ClearedTxnType,
  SetClearedStatusArgs,
  SetClearedStatusResult,
  ClearedSplit,
  ClearedStatusReadback,
} from "./types.js";

// Generated entity interfaces (Invoice, Customer, ...), ENTITIES, EntityName,
// EntityTypeMap, WritableEntityName, SingletonEntityName.
export * from "./generated/entities.js";
