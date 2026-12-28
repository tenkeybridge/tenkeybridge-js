import { resolveCompanyId } from "./companyId.js";
import { apiRequest } from "./http.js";
import { OAuthClient, DEFAULT_BASE_URL } from "./oauth.js";
import { TokenManager } from "./tokens.js";
import { ENTITIES, type EntityName, type EntityTypeMap, type VoidableEntityName, type WritableEntityName } from "./generated/entities.js";
import type {
  AccessSummary, ClearedStatusReadback, ConnectionStatus, ClearedTxnType, QueryResult, RawQueryResponse, ReportResponse, SetClearedStatusArgs, SetClearedStatusResult, TokenSet,
} from "./types.js";

export { DEFAULT_BASE_URL };

type FetchLike = typeof fetch;

export interface QueryOptions {
  where?: string | undefined;
  maxResults?: number | undefined;
  startPosition?: number | undefined;
}

const DEFAULT_PAGE_SIZE = 500;

export interface EntityReadAccessor<T> {
  get(id: string): Promise<T>;
  query(opts?: QueryOptions): Promise<QueryResult<T>>;
  queryAll(opts?: Omit<QueryOptions, "startPosition">): AsyncGenerator<T, void, void>;
}

export interface SingletonReadAccessor<T> {
  get(): Promise<T>;
}

/**
 * Per-call write options. `requestId` is QuickBooks Online's idempotency key
 * (the `requestid` query parameter): resend the same write with the same id
 * after a timeout or dropped connection and the gateway answers with the
 * original result instead of applying it twice. 1-50 printable ASCII
 * characters, no spaces (a UUID works); use a fresh id for every new write.
 */
export interface WriteOptions {
  requestId?: string | undefined;
}

export interface EntityWriteAccessor<T> {
  create(payload: T, opts?: WriteOptions): Promise<T>;
  update(payload: T & { Id: string }, opts?: WriteOptions): Promise<T>;
  delete(args: { Id: string; SyncToken?: string }, opts?: WriteOptions): Promise<unknown>;
}

/** Extra method on entities the gateway can void (Invoice, SalesReceipt, Purchase, BillPayment, plus the TenkeyBridge extensions Bill, VendorCredit, Deposit, JournalEntry, InventoryAdjustment). */
export interface EntityVoidAccessor<T> {
  /**
   * Voids a transaction (`POST ?operation=void`). On QuickBooks Desktop the
   * record stays in place with its totals zeroed and its memo prefixed `VOID:`;
   * it is not deleted. SyncToken is required and verified (mismatch is a 5010
   * stale-object error). Resolves to the post-void record as re-read from
   * QuickBooks; see {@link isVoided}.
   */
  void(args: { Id: string; SyncToken: string }, opts?: WriteOptions): Promise<T>;
}

/** Read+write accessor for a writable, non-singleton entity. */
export type FullEntityAccessor<T> = EntityReadAccessor<T> & EntityWriteAccessor<T>;

/** Type-level gating: only entities in WritableEntityName expose write methods,
 * and singletons (CompanyInfo, Preferences) expose the no-argument get() shape. */
type AccessorFor<E extends EntityName> = (typeof ENTITIES)[E]["singleton"] extends true
  ? SingletonReadAccessor<EntityTypeMap[E]>
  : E extends WritableEntityName
    ? FullEntityAccessor<EntityTypeMap[E]> & (E extends VoidableEntityName ? EntityVoidAccessor<EntityTypeMap[E]> : unknown)
    : EntityReadAccessor<EntityTypeMap[E]>;

export type ClientAccessors = { [E in EntityName as (typeof ENTITIES)[E]["accessor"]]: AccessorFor<E> };

export interface StaticTokenAuth {
  accessToken: string;
}

export interface ClientCredentialsAuth {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  tokens?: TokenSet | undefined;
  onTokensRefreshed?: ((tokens: TokenSet) => void | Promise<void>) | undefined;
}

export interface TenkeyBridgeClientOptions {
  /** The Company ID shown in the portal — the `{companyId}` in `/v3/company/{companyId}`
   *  (QuickBooks Online calls it the realmId). */
  companyId?: string | undefined;
  /** @deprecated since 0.4.0 — use `companyId`. Removed in a future minor release. */
  realmId?: string | undefined;
  auth: StaticTokenAuth | ClientCredentialsAuth | TokenManager;
  baseUrl?: string | undefined;
  fetch?: FetchLike | undefined;
}

function isTokenManager(auth: TenkeyBridgeClientOptions["auth"]): auth is TokenManager {
  return auth instanceof TokenManager;
}

function isStaticTokenAuth(auth: TenkeyBridgeClientOptions["auth"]): auth is StaticTokenAuth {
  return "accessToken" in auth;
}

function buildQueryString(entity: string, opts: QueryOptions | undefined): string {
  let sql = `select * from ${entity}`;
  if (opts?.where) sql += ` where ${opts.where}`;
  if (opts?.startPosition !== undefined) sql += ` startposition ${opts.startPosition}`;
  if (opts?.maxResults !== undefined) sql += ` maxresults ${opts.maxResults}`;
  return sql;
}

/**
 * Typed Node.js client for TenkeyBridge — the QuickBooks Online-compatible
 * REST API for QuickBooks Desktop & Enterprise. See
 * apps/gateway/src/rest/routes.ts (gateway) for the wire contract this
 * mirrors.
 */
export class TenkeyBridgeClient {
  readonly companyId: string;
  /** @deprecated since 0.4.0 — use `companyId`. */
  get realmId(): string {
    return this.companyId;
  }
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly getToken: () => Promise<string>;
  private readonly invalidateToken: (() => void) | undefined;

  constructor(opts: TenkeyBridgeClientOptions) {
    this.companyId = resolveCompanyId(opts);
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = opts.fetch ?? globalThis.fetch;

    if (isTokenManager(opts.auth)) {
      const manager = opts.auth;
      this.getToken = () => manager.getAccessToken();
      this.invalidateToken = () => manager.invalidate();
    } else if (isStaticTokenAuth(opts.auth)) {
      const accessToken = opts.auth.accessToken;
      this.getToken = () => Promise.resolve(accessToken);
      this.invalidateToken = undefined;
    } else {
      const auth = opts.auth;
      const oauth = new OAuthClient({
        clientId: auth.clientId,
        clientSecret: auth.clientSecret,
        baseUrl: this.baseUrl,
        fetch: this.fetchImpl,
      });
      const manager = new TokenManager({
        oauth,
        tokens: auth.tokens ?? { refreshToken: auth.refreshToken },
        onTokensRefreshed: auth.onTokensRefreshed,
      });
      this.getToken = () => manager.getAccessToken();
      this.invalidateToken = () => manager.invalidate();
    }

    Object.assign(this, this.buildAccessors());
  }

  /** Typed query: `select * from <Entity> [where ...] [startposition n] [maxresults n]`. */
  async query<E extends EntityName>(entity: E, opts?: QueryOptions): Promise<QueryResult<EntityTypeMap[E]>> {
    const def = ENTITIES[entity];
    return this.query_(def.name, opts) as Promise<QueryResult<EntityTypeMap[E]>>;
  }

  /** Escape hatch: run raw QBO-SQL and get the untyped wire response back. */
  async rawQuery(sql: string): Promise<RawQueryResponse> {
    return apiRequest<RawQueryResponse>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "GET",
      path: `/v3/company/${this.companyId}/query`,
      query: { query: sql },
    });
  }

  /**
   * What this credential is allowed to do (restricted keys, a TenkeyBridge
   * extension), from `GET /entitlements`. Returns undefined against a
   * gateway that predates restricted keys: treat that as full access. Costs
   * no QuickBooks round trip.
   */
  async access(): Promise<AccessSummary | undefined> {
    const res = await apiRequest<{ Entitlements?: { access?: AccessSummary } }>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "GET",
      path: `/v3/company/${this.companyId}/entitlements`,
    });
    return res.Entitlements?.access;
  }

  /**
   * Is this company file reachable right now? `GET /connection`, a TenkeyBridge
   * extension that costs no QuickBooks round trip. An offline file answers 200
   * with `online: false`. For a Web Connector file `lastSeenAt` is the last
   * stored check-in and can be null or slightly behind while `online` is true.
   * Check before a batch; a write that meets an offline file fails with
   * `503 AGENT_OFFLINE` and `retryAfterMs`.
   */
  async connection(): Promise<ConnectionStatus> {
    const res = await apiRequest<{ Connection: ConnectionStatus }>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "GET",
      path: `/v3/company/${this.companyId}/connection`,
    });
    return res.Connection;
  }

  /** Run a report: `GET /reports/:name`. Undefined params are dropped. */
  async report(name: string, params: Record<string, string | number | undefined> = {}): Promise<ReportResponse> {
    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries(params)) if (v !== undefined) query[k] = String(v);
    return apiRequest<ReportResponse>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "GET",
      path: `/v3/company/${this.companyId}/reports/${encodeURIComponent(name)}`,
      query,
    });
  }

  /**
   * Sets QuickBooks Desktop's cleared status on an existing transaction (TenkeyBridge extension,
   * `POST /clearedstatus`). TxnId alone sets the transaction's own bank side; with a LineId it sets that one
   * line's account side. Works on a Purchase (check), Deposit, BillPayment (check) and JournalEntry; a Transfer
   * is refused by QuickBooks (422 UNSUPPORTED_BY_DESKTOP). It is a set, so repeating it is harmless; `requestId`
   * adds the usual replay protection. Read it back with {@link getClearedStatus}.
   */
  async setClearedStatus(args: SetClearedStatusArgs, opts?: WriteOptions): Promise<SetClearedStatusResult> {
    const res = await apiRequest<{ ClearedStatus: SetClearedStatusResult }>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "POST",
      path: `/v3/company/${this.companyId}/clearedstatus`,
      query: { requestid: opts?.requestId },
      body: args,
    });
    return res.ClearedStatus;
  }

  /**
   * Reads the cleared status of every bank / balance sheet split of one transaction (`GET /clearedstatus`):
   * one extra bounded QuickBooks read (the transaction's own accounts over its own date), never a whole-file query.
   */
  async getClearedStatus(args: { txnId: string; txnType: ClearedTxnType }): Promise<ClearedStatusReadback> {
    const res = await apiRequest<{ ClearedStatus: ClearedStatusReadback }>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "GET",
      path: `/v3/company/${this.companyId}/clearedstatus`,
      query: { txnid: args.txnId, txntype: args.txnType },
    });
    return res.ClearedStatus;
  }

  private async getById<T>(urlPath: string, id: string, entityName: string): Promise<T> {
    const res = await apiRequest<Record<string, unknown>>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "GET",
      path: `/v3/company/${this.companyId}/${urlPath}/${encodeURIComponent(id)}`,
    });
    return res[entityName] as T;
  }

  private async create<T>(urlPath: string, entityName: string, payload: T, opts?: WriteOptions): Promise<T> {
    const res = await apiRequest<Record<string, unknown>>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "POST",
      path: `/v3/company/${this.companyId}/${urlPath}`,
      query: { requestid: opts?.requestId },
      body: payload,
    });
    return res[entityName] as T;
  }

  private async update<T>(urlPath: string, entityName: string, payload: T & { Id: string }, opts?: WriteOptions): Promise<T> {
    const res = await apiRequest<Record<string, unknown>>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "POST",
      path: `/v3/company/${this.companyId}/${urlPath}`,
      query: { operation: "update", requestid: opts?.requestId },
      body: payload,
    });
    return res[entityName] as T;
  }

  private async delete(urlPath: string, args: { Id: string; SyncToken?: string }, opts?: WriteOptions): Promise<unknown> {
    return apiRequest<unknown>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "POST",
      path: `/v3/company/${this.companyId}/${urlPath}`,
      query: { operation: "delete", requestid: opts?.requestId },
      body: args,
    });
  }

  private async void_(urlPath: string, entityName: string, args: { Id: string; SyncToken: string }, opts?: WriteOptions): Promise<unknown> {
    const res = await apiRequest<Record<string, unknown>>({
      fetchImpl: this.fetchImpl,
      baseUrl: this.baseUrl,
      getToken: this.getToken,
      invalidate: this.invalidateToken,
      method: "POST",
      path: `/v3/company/${this.companyId}/${urlPath}`,
      query: { operation: "void", requestid: opts?.requestId },
      body: args,
    });
    return res[entityName];
  }

  private async query_(entityName: string, opts: QueryOptions | undefined): Promise<QueryResult<unknown>> {
    const raw = await this.rawQuery(buildQueryString(entityName, opts));
    const rows = (raw.QueryResponse[entityName] as unknown[] | undefined) ?? [];
    return {
      entities: rows,
      startPosition: raw.QueryResponse.startPosition ?? 1,
      maxResults: raw.QueryResponse.maxResults ?? rows.length,
      time: raw.time,
    };
  }

  private async *queryAll_(
    entityName: string,
    opts: Omit<QueryOptions, "startPosition"> | undefined,
  ): AsyncGenerator<unknown, void, void> {
    const pageSize = opts?.maxResults ?? DEFAULT_PAGE_SIZE;
    let startPosition = 1;
    for (;;) {
      const page = await this.query_(entityName, {
        where: opts?.where,
        maxResults: pageSize,
        startPosition,
      });
      for (const row of page.entities) yield row;
      if (page.entities.length < pageSize) return;
      startPosition += page.entities.length;
    }
  }

  private buildAccessors(): Record<string, unknown> {
    const accessors: Record<string, unknown> = {};
    for (const def of Object.values(ENTITIES)) {
      const urlPath = def.urlPath;
      const entityName = def.name;

      if (def.singleton) {
        const singletonId = entityName === "CompanyInfo" ? this.companyId : "1";
        accessors[def.accessor] = {
          get: () => this.getById(urlPath, singletonId, entityName),
        };
        continue;
      }

      const readAccessor: Record<string, unknown> = {
        get: (id: string) => this.getById(urlPath, id, entityName),
        query: (opts?: QueryOptions) => this.query_(entityName, opts),
        queryAll: (opts?: Omit<QueryOptions, "startPosition">) => this.queryAll_(entityName, opts),
      };

      if (def.write !== "none") {
        readAccessor.create = (payload: unknown, opts?: WriteOptions) => this.create(urlPath, entityName, payload, opts);
        readAccessor.update = (payload: { Id: string }, opts?: WriteOptions) => this.update(urlPath, entityName, payload, opts);
        readAccessor.delete = (args: { Id: string; SyncToken?: string }, opts?: WriteOptions) => this.delete(urlPath, args, opts);
      }

      if (def.voidable) {
        readAccessor.void = (args: { Id: string; SyncToken: string }, opts?: WriteOptions) => this.void_(urlPath, entityName, args, opts);
      }

      accessors[def.accessor] = readAccessor;
    }
    return accessors;
  }
}

export interface TenkeyBridgeClient extends ClientAccessors {}
