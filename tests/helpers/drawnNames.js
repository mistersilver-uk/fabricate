const NAMING = Object.freeze([
  'aria-label',
  'aria-description',
  'title',
  'placeholder',
  'alt',
  'data-tooltip-text',
]);

/**
 * Every distinct non-blank naming attribute value on `root` and its descendants, sorted: the
 * attributes in `NAMING` only, so text an `aria-labelledby` points at is covered only where a test
 * checks that element's `textContent`.
 */
export function drawnNames(root) {
  const named = [root, ...root.querySelectorAll(NAMING.map((name) => `[${name}]`).join(', '))];
  const values = named.flatMap((node) => NAMING.map((name) => node.getAttribute(name)?.trim()));
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
