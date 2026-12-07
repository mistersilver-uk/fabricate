const NAMING = Object.freeze(['aria-label', 'title', 'placeholder', 'data-tooltip-text']);

/** Every distinct non-blank naming attribute value on `root` and its descendants, sorted. */
export function drawnNames(root) {
  const named = [root, ...root.querySelectorAll(NAMING.map((name) => `[${name}]`).join(', '))];
  const values = named.flatMap((node) => NAMING.map((name) => node.getAttribute(name)?.trim()));
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
