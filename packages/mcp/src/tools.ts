import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ENTITIES, TenkeyBridgeApiError, type EntityName, type QueryOptions } from "@tenkeybridge/client";
import { z } from "zod";
import { resolveCatalog, resolveEntityName } from "./catalog.js";
import { toolVisible, type AccessSummary } from "./access.js";

export interface EntityAccessorLike {
  get?(id?: string): Promise<unknown>;
  query?(opts?: QueryOptions): Promise<unknown>;
  create?(payload: unknown): Promise<unknown>;
  update?(payload: unknown): Promise<unknown>;
  delete?(args: { Id: string; SyncToken?: string }): Promise<unknown>;
  void?(args: { Id: string; SyncToken: string }): Promise<unknown>;
}

export type GatewayClient = Record<string, unknown> & {
  query(entity: string, opts?: QueryOptions): Promise<unknown>;
  connection?(): Promise<unknown>;
  report?(name: string, params?: Record<string, string>): Promise<unknown>;
  setClearedStatus?(args: { TxnId: string; LineId?: string; ClearedStatus: string; TxnType?: string }, opts?: { requestId?: string }): Promise<unknown>;
  getClearedStatus?(args: { txnId: string; txnType: string }): Promise<unknown>;
};

type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

function ok(result: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
}

function fail(message: string): ToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

function failure(err: unknown): ToolResult {
  if (err instanceof TenkeyBridgeApiError) {
    return fail(
      JSON.stringify(
        {
          status: err.status,
          code: err.code,
          message: err.message,
          fixes: err.tkb?.fixes,
          docsUrl: err.tkb?.docsUrl,
          ...(err.code === "SCOPE_DENIED"
            ? { hint: "This credential is restricted. Ask the owner of this OAuth app to widen its access in the TenkeyBridge portal. Do not retry." }
            : {}),
          ...(err.code === "IP_NOT_ALLOWED"
            ? { hint: "This OAuth app only accepts calls from certain IP addresses and this server is not one of them. Ask the owner to add this server's public address under Allowed IP addresses in the TenkeyBridge portal. Do not retry or re-authorize." }
            : {}),
        },
        null,
        2,
      ),
    );
  }
  return fail(err instanceof Error ? err.message : String(err));
}

function unknownEntity(name: string): ToolResult {
  const gap = resolveCatalog(name);
  if (gap) {
    if (gap.verdict === "live") {
      // Live platform endpoints (Reports, Batch, CDC, ...) aren't entities — no accessor
      // exists for them, so don't fall through to the gap-caveat shape below, which would
      // read as "call this tool, mind the caveats" and send an agent into a retry loop.
      return fail(
        `${gap.entity} is a platform endpoint, not reachable through this server's entity tools. ` +
          `${gap.entity === "Reports" ? "Use the run_report tool." : `Call the REST API directly: ${gap.usage}.`} Detail: compat://entity/${gap.entity.toLowerCase()}`,
      );
    }
    const cases = gap.unsupported
      .map((u) => `- ${u.case}: ${u.error}${u.workaround ? ` — workaround: ${u.workaround}` : ""}`)
      .join("\n");
    return fail(`${gap.entity}: ${gap.headline}\n${cases}\nDetail: compat://entity/${gap.entity.toLowerCase()}`);
  }
  return fail(
    `Unknown entity "${name}". Supported entities: ${Object.keys(ENTITIES).join(", ")}. ` +
      `Read the compat://catalog resource to check support before calling.`,
  );
}

function accessor(client: GatewayClient, name: EntityName): EntityAccessorLike {
  return client[ENTITIES[name].accessor] as EntityAccessorLike;
}

function readOnly(name: EntityName): ToolResult {
  const entry = resolveCatalog(name);
  return fail(
    `${name} is read-only through TenkeyBridge (write: ${ENTITIES[name].write}).` +
      (entry ? ` ${entry.headline}` : "") +
      ` Detail: compat://entity/${name.toLowerCase()}`,
  );
}

export function registerTools(server: McpServer, client: GatewayClient, access?: AccessSummary): void {
  // Restricted keys: hide tools the credential cannot use at all. Best-effort UX only;
  // the gateway enforces. No access block (older gateway) leaves every tool listed.
  const hide = (name: string, tool: { disable(): void }): void => {
    if (!toolVisible(access, name)) tool.disable();
  };

  const entityArg = z
    .string()
    .describe('Entity name, e.g. "Invoice" or "Customer" (case-insensitive). See compat://catalog.');

  hide("query", server.registerTool(
    "query",
    {
      description:
        "Run a QBO-style query against the connected QuickBooks Desktop company file. " +
        "Supports AND-joined WHERE conditions (=, !=, <, >, <=, >=, IN, LIKE; no OR) plus startPosition/maxResults paging. " +
        "Check the compat://catalog resource for entity support first.",
      inputSchema: {
        entity: entityArg,
        where: z.string().optional().describe("WHERE conditions in QBO query grammar, joined with AND (there is no OR), e.g. \"CustomerRef = '12' AND TxnDate >= '2026-01-01'\""),
        startPosition: z.number().int().positive().optional(),
        maxResults: z.number().int().positive().max(1000).optional(),
      },
    },
    async ({ entity, where, startPosition, maxResults }) => {
      const name = resolveEntityName(entity);
      if (!name) return unknownEntity(entity);
      try {
        return ok(await client.query(name, {
          ...(where !== undefined ? { where } : {}),
          ...(startPosition !== undefined ? { startPosition } : {}),
          ...(maxResults !== undefined ? { maxResults } : {}),
        }));
      } catch (err) {
        return failure(err);
      }
    },
  ));

  hide("run_report", server.registerTool(
    "run_report",
    {
      description:
        "Run a QuickBooks Desktop report and get QBO-style report JSON (Header, Columns, Rows). " +
        "Report names are QBO names such as ProfitAndLoss, BalanceSheet or CashFlow, plus Desktop extension reports. " +
        "Params use QBO names, e.g. start_date, end_date, date_macro, accounting_method, summarize_column_by, " +
        "customer, vendor, item, class, account, account_type, transaction_type, columns, report_date, " +
        "start_moddate, end_moddate. BudgetOverview and BudgetVsActuals take fiscal_year instead of dates; " +
        "MissingChecks requires account, and JobProfitabilityDetail and JobEstimatesVsActualsDetail require customer. " +
        "ClassSales gives income by class; TransactionListWithSplits lists every split line. " +
        "The payroll reports (PayrollTransactionDetail, PayrollSummary and four more) take a period only (start_date, end_date or date_macro). " +
        "Read compat://entity/reports for the available reports and which params each takes.",
      inputSchema: {
        report: z.string().describe('Report name, e.g. "ProfitAndLoss" (case-insensitive).'),
        params: z.record(z.string()).optional().describe('Query params, e.g. { "date_macro": "Last Month" }.'),
      },
    },
    async ({ report, params }) => {
      if (!client.report) return fail("This TenkeyBridge client has no report() method; upgrade @tenkeybridge/client to 0.5.0.");
      try {
        return ok(await client.report(report, params ?? {}));
      } catch (err) {
        return failure(err);
      }
    },
  ));

  hide("get_connection", server.registerTool(
    "get_connection",
    {
      description:
        "Check whether the QuickBooks company file is reachable right now: { online, transport (agent, qbwc, sandbox or null), lastSeenAt }. " +
        "An offline file answers online false, not an error. For a Web Connector file lastSeenAt is the last stored check-in " +
        "and can be null or slightly behind while online is true. Costs no QuickBooks round trip.",
      inputSchema: {},
    },
    async () => {
      if (!client.connection) return fail("This TenkeyBridge client has no connection() method; upgrade @tenkeybridge/client to 0.10.1.");
      try {
        return ok(await client.connection());
      } catch (err) {
        return failure(err);
      }
    },
  ));

  hide("get", server.registerTool(
    "get",
    {
      description:
        "Fetch one entity by Id (singletons like CompanyInfo and Preferences need no id).",
      inputSchema: {
        entity: entityArg,
        id: z.string().optional().describe("Entity Id — required unless the entity is a singleton."),
      },
    },
    async ({ entity, id }) => {
      const name = resolveEntityName(entity);
      if (!name) return unknownEntity(entity);
      const acc = accessor(client, name);
      if (!acc?.get) return fail(`${name} does not support get. See compat://entity/${name.toLowerCase()}.`);
      try {
        if (ENTITIES[name].singleton) return ok(await acc.get());
        if (!id) return fail(`${name} requires an id — pass the entity Id (use the query tool to find one).`);
        return ok(await acc.get(id));
      } catch (err) {
        return failure(err);
      }
    },
  ));

  hide("create", server.registerTool(
    "create",
    {
      description:
        "Create an entity from QBO-shaped JSON (same payloads as the QuickBooks Online API). " +
        "Check compat://entity/{name} for field support first.",
      inputSchema: {
        entity: entityArg,
        payload: z.record(z.unknown()).describe("QBO-shaped entity JSON."),
      },
    },
    async ({ entity, payload }) => {
      const name = resolveEntityName(entity);
      if (!name) return unknownEntity(entity);
      if (ENTITIES[name].write === "none") return readOnly(name);
      try {
        return ok(await accessor(client, name).create!(payload));
      } catch (err) {
        return failure(err);
      }
    },
  ));

  hide("update", server.registerTool(
    "update",
    {
      description:
        "Sparse-update an entity: payload must include Id plus only the fields to change.",
      inputSchema: {
        entity: entityArg,
        payload: z.record(z.unknown()).describe("Must include Id; include only fields being changed."),
      },
    },
    async ({ entity, payload }) => {
      const name = resolveEntityName(entity);
      if (!name) return unknownEntity(entity);
      if (ENTITIES[name].write === "none") return readOnly(name);
      if (typeof payload.Id !== "string" || payload.Id.length === 0) {
        return fail("update payload must include the entity's Id (string). Updates are sparse — send Id + changed fields only.");
      }
      try {
        return ok(await accessor(client, name).update!(payload));
      } catch (err) {
        return failure(err);
      }
    },
  ));

  hide("delete", server.registerTool(
    "delete",
    {
      description: "Delete an entity by Id (SyncToken optional, as in QBO).",
      inputSchema: {
        entity: entityArg,
        id: z.string(),
        syncToken: z.string().optional(),
      },
    },
    async ({ entity, id, syncToken }) => {
      const name = resolveEntityName(entity);
      if (!name) return unknownEntity(entity);
      if (ENTITIES[name].write === "none") return readOnly(name);
      try {
        return ok(await accessor(client, name).delete!({ Id: id, ...(syncToken ? { SyncToken: syncToken } : {}) }));
      } catch (err) {
        return failure(err);
      }
    },
  ));

  hide("void", server.registerTool(
    "void",
    {
      description:
        "Void a transaction by Id + SyncToken (QBO ?operation=void). Supported: Invoice, SalesReceipt, Purchase, BillPayment, and as TenkeyBridge extensions Bill, VendorCredit, Deposit, JournalEntry, InventoryAdjustment. " +
        "Destructive: on QuickBooks Desktop the record stays but its totals are zeroed and its memo is prefixed \"VOID:\". " +
        "Returns the post-void record. Fetch the current SyncToken with the get tool first.",
      inputSchema: {
        entity: entityArg,
        id: z.string(),
        syncToken: z.string().describe("Current SyncToken of the transaction (required; a stale token is rejected)."),
      },
    },
    async ({ entity, id, syncToken }) => {
      const name = resolveEntityName(entity);
      if (!name) return unknownEntity(entity);
      if (!ENTITIES[name].voidable) {
        const supported = Object.values(ENTITIES).filter((e) => e.voidable).map((e) => e.name).join(", ");
        return fail(`${name} cannot be voided through TenkeyBridge. Voidable entities: ${supported}.`);
      }
      try {
        return ok(await accessor(client, name).void!({ Id: id, SyncToken: syncToken }));
      } catch (err) {
        return failure(err);
      }
    },
  ));

  const CLEARED_NEEDS = "This TenkeyBridge client has no cleared status methods; upgrade @tenkeybridge/client to 0.8.0.";

  hide("set_cleared_status", server.registerTool(
    "set_cleared_status",
    {
      description:
        "Set QuickBooks Desktop's cleared status (Cleared, NotCleared, Pending) on an existing Purchase (check), Deposit, BillPayment (check) or JournalEntry. " +
        "A TenkeyBridge extension (QBO has no equivalent). With only the transaction id it sets the transaction's own bank/card side " +
        "(a journal entry's first line); with line_id it sets that one line's account side, which must be a bank or other balance sheet account " +
        "other than A/R and A/P (an expense or income line is refused). A Transfer cannot be cleared through the API. " +
        "Setting a status is idempotent, so retrying is safe; pass request_id (and txn_type) for replay protection. " +
        "Use get_cleared_status to confirm what stuck.",
      inputSchema: {
        txn_id: z.string().describe("Id of the transaction, as returned by get/query."),
        cleared_status: z.enum(["Cleared", "NotCleared", "Pending"]),
        line_id: z.string().optional().describe("Line.Id of the line whose account side to set; omit to set the transaction's own bank side."),
        txn_type: z.enum(["Purchase", "Deposit", "BillPayment", "JournalEntry"]).optional().describe("Entity of the transaction; lets a lost outcome be reconciled with a read."),
        request_id: z.string().optional().describe("Idempotency key (1-50 printable ASCII characters)."),
      },
    },
    async ({ txn_id, cleared_status, line_id, txn_type, request_id }) => {
      if (!client.setClearedStatus) return fail(CLEARED_NEEDS);
      try {
        return ok(await client.setClearedStatus(
          { TxnId: txn_id, ClearedStatus: cleared_status, ...(line_id !== undefined ? { LineId: line_id } : {}), ...(txn_type !== undefined ? { TxnType: txn_type } : {}) },
          request_id !== undefined ? { requestId: request_id } : {},
        ));
      } catch (err) {
        return failure(err);
      }
    },
  ));

  hide("get_cleared_status", server.registerTool(
    "get_cleared_status",
    {
      description:
        "Read the cleared status of each bank / balance sheet split of one transaction (Purchase, Deposit, BillPayment, JournalEntry, or Transfer). " +
        "Costs one extra bounded QuickBooks read (the transaction's own accounts on its own date). Each split has Role, LineId (to send to set_cleared_status) and ClearedStatus; " +
        "SetByTxnId marks the split a set without line_id would change. Other values QuickBooks reports (such as a reconciled state) are passed through as it spells them.",
      inputSchema: {
        txn_id: z.string(),
        txn_type: z.enum(["Purchase", "Deposit", "BillPayment", "JournalEntry", "Transfer"]),
      },
    },
    async ({ txn_id, txn_type }) => {
      if (!client.getClearedStatus) return fail(CLEARED_NEEDS);
      try {
        return ok(await client.getClearedStatus({ txnId: txn_id, txnType: txn_type }));
      } catch (err) {
        return failure(err);
      }
    },
  ));
}
