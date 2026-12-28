/** 0.4.0: TenkeyBridge calls QuickBooks' realmId the Company ID. `realmId`
 *  stays accepted for one minor release; conflicting values are a bug in
 *  the caller, so they throw instead of silently picking one. */
export function resolveCompanyId(opts: { companyId?: string | undefined; realmId?: string | undefined }): string {
  const { companyId, realmId } = opts;
  // "" is treated as unset, consistent with @tenkeybridge/mcp.
  if (companyId && realmId && companyId !== realmId) {
    throw new TypeError(
      `companyId and realmId (deprecated) disagree ("${companyId}" vs "${realmId}"); pass companyId only.`,
    );
  }
  const id = companyId || realmId;
  if (!id) throw new TypeError("companyId is required: the Company ID shown in the TenkeyBridge portal.");
  return id;
}
