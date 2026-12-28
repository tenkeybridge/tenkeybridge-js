import { ENTITIES, type EntityName } from "@tenkeybridge/client";
import { CATALOG, type CatalogEntry } from "./generated/catalog.js";

export function resolveCatalog(name: string): CatalogEntry | undefined {
  const key = Object.keys(CATALOG).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? CATALOG[key] : undefined;
}

export function resolveEntityName(name: string): EntityName | undefined {
  return (Object.keys(ENTITIES) as EntityName[]).find(
    (e) => e.toLowerCase() === name.toLowerCase(),
  );
}

export type CatalogSummaryRow = Pick<
  CatalogEntry,
  "entity" | "verdict" | "group" | "read" | "write" | "headline" | "usage"
>;

export function catalogSummary(): CatalogSummaryRow[] {
  return Object.values(CATALOG).map(({ entity, verdict, group, read, write, headline, usage }) => ({
    entity,
    verdict,
    group,
    read,
    write,
    headline,
    ...(usage ? { usage } : {}),
  }));
}
