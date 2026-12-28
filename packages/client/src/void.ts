/**
 * Detects a transaction that QuickBooks Desktop has voided.
 *
 * On Desktop a void does not delete anything: the record stays in place with
 * its header totals zeroed and its memo (QBO `PrivateNote`) rewritten to
 * `VOID:` (no original memo) or `VOID: <original memo>`. Checks (Purchase)
 * additionally get ` GJE, RGJE created on MM/DD/YYYY` appended (the date the void ran, not the check date).
 *
 * This is a **positive signal only**. `true` means the record carries the
 * void markers Desktop writes; `false` means "not known to be voided", not
 * "definitely live". It is deliberately conservative: it requires both
 * `TotalAmt === 0` and a `PrivateNote` that starts with `VOID:`. A genuine
 * zero-dollar transaction without the prefix, or a memo that merely mentions
 * "VOID" later in the text, is not reported as voided. A voided record whose
 * memo was edited afterwards to drop the prefix will also read as not voided.
 *
 * It also reads `false` for a voided JournalEntry (no `TotalAmt` or header
 * memo on Desktop) and a voided InventoryAdjustment (no `TotalAmt`): neither
 * carries both markers. For those, re-read the record and check its lines.
 */
export function isVoided(txn: object | null | undefined): boolean {
  if (!txn) return false;
  const { TotalAmt, PrivateNote } = txn as { TotalAmt?: unknown; PrivateNote?: unknown };
  return TotalAmt === 0 && typeof PrivateNote === "string" && PrivateNote.startsWith("VOID:");
}
