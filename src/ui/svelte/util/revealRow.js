import { tick } from 'svelte';

/**
 * The page of a paginated list that holds the item with `id`, or -1 when the list does not.
 *
 * @param {Array<{ id?: string|number }>} items The list as it is paged.
 * @param {string|number} id The item's id, compared as a string.
 * @param {number} pageSize Items per page.
 * @returns {number}
 */
export function pageHolding(items, id, pageSize) {
  const index = Array.isArray(items)
    ? items.findIndex((item) => String(item?.id) === String(id))
    : -1;
  if (index < 0) return -1;
  return Math.floor(index / (Number(pageSize) > 0 ? Number(pageSize) : 1));
}

/**
 * Once the pending update has drawn, scroll the first row under the list's root that `selector`
 * matches and `isRow` accepts into view at its nearest edge, as a rule row scrolls itself open.
 *
 * @param {() => (Element|null|undefined)} getRoot Reads the list's root after the update.
 * @param {string} selector The rows' selector, such as `[data-recipe-id]`.
 * @param {(row: HTMLElement) => boolean} isRow Whether a row is the one to reveal.
 * @returns {Promise<Element|null>} The row scrolled, or null when none is drawn.
 */
export async function revealRow(getRoot, selector, isRow) {
  await tick();
  const rows = getRoot()?.querySelectorAll?.(selector) ?? [];
  const row = [...rows].find((node) => isRow(node)) ?? null;
  row?.scrollIntoView?.({ block: 'nearest' });
  return row;
}
