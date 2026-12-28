/**
 * Build a quoted, escaped string literal for a QBO query `where` clause.
 * Backslash and single quote are backslash-escaped (QBO style:
 * `O'Brien` -> `'O\'Brien'`).
 *
 * ```ts
 * client.query("Customer", { where: `DisplayName = ${qboString(name)}` });
 * ```
 *
 * Requires a gateway whose query parser accepts `\'` and `\\` inside string
 * literals; older gateways reject escaped quotes.
 */
export function qboString(value: string): string {
  return `'${value.replace(/[\\']/g, (c) => `\\${c}`)}'`;
}
