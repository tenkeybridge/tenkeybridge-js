import type { AccessSummary } from "@tenkeybridge/client";
export type { AccessSummary };

type Op = "read" | "create" | "update" | "delete" | "void" | "send";

/** Operation (and the pseudo-entity, when the tool is not entity-scoped) each tool needs. */
const NEEDS: Record<string, { op: Op; entity?: string }> = {
  query: { op: "read" },
  get: { op: "read" },
  create: { op: "create" },
  update: { op: "update" },
  delete: { op: "delete" },
  void: { op: "void" },
  run_report: { op: "read", entity: "Report" },
  get_cleared_status: { op: "read", entity: "ClearedStatus" },
  set_cleared_status: { op: "update", entity: "ClearedStatus" },
};

function layerAllows(rules: AccessSummary["rules"], op: Op, entity?: string): boolean {
  return rules.some((r) => {
    if (!r.ops.includes(op)) return false;
    if (!entity) return true; // entity-scoped tool: any rule granting the op is enough to list it
    return r.entity === "*" || r.entity === entity;
  });
}

/**
 * Should this tool be listed for a credential with this access? True when
 * `access` is absent (older gateway: unknown means list everything). For
 * entity-scoped tools one granting rule anywhere keeps the tool; the gateway
 * still refuses entities outside the rule, and SCOPE_DENIED text surfaces.
 */
export function toolVisible(access: AccessSummary | undefined, tool: string): boolean {
  if (!access) return true;
  const need = NEEDS[tool];
  if (!need) return true;
  if (!layerAllows(access.rules, need.op, need.entity)) return false;
  if (access.companyRules && !layerAllows(access.companyRules, need.op, need.entity)) return false;
  return true;
}
