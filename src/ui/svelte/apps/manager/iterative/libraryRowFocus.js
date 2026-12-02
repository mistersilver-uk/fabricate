/**
 * Where focus goes once a library row is deleted: `handle` of the row now at `index`, else of the
 * one before it, else the adder. Counters, Statuses and Every session share it.
 */
export function focusAfterLibraryDelete(
  root,
  { rowSelector, adderSelector, handle = '[data-sortable-disclosure]' },
  index
) {
  const rows = [...(root?.querySelectorAll(rowSelector) ?? [])];
  const row = rows[index] ?? rows[index - 1];
  (row?.querySelector(handle) ?? root?.querySelector(adderSelector))?.focus();
}
