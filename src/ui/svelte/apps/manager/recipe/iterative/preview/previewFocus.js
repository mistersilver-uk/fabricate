/**
 * Where keyboard focus lands after each Preview transition (`ui-entity-editors` § Iterative
 * Recipe Preview): always a node that survives the change, found inside the Preview's own root.
 * Each entry lists its targets in preference order.
 */
const CARD = '[data-iterative-preview-action][data-iterative-preview-card-state="ready"] button';

export const PREVIEW_FOCUS_TARGETS = Object.freeze({
  start: [CARD, '[data-iterative-preview-actions]'],
  ended: ['[data-iterative-preview-next]', '[data-iterative-preview-end]'],
  next: ['[data-iterative-preview-start]'],
  restart: ['[data-iterative-preview-start]'],
  refused: ['[data-iterative-preview-start]'],
  actor: ['[data-iterative-preview-character]'],
});

/** Focuses the first present, enabled target of `transition` in `root`; answers it, else `false`. */
export function movePreviewFocus(root, transition) {
  for (const selector of PREVIEW_FOCUS_TARGETS[transition] ?? []) {
    const target = root?.querySelector(selector);
    if (!target || target.disabled) continue;
    target.focus();
    return target;
  }
  return false;
}
