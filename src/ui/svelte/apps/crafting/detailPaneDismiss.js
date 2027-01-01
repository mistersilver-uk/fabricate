// The two browser-side facts behind closing the crafting details pane: whether an Escape press is
// the pane's to take, and where focus goes once it has closed.

// An Escape that a layer above the pane already took, or that belongs to a control still open,
// never closes it. The search field keeps its own Escape while it holds text.
export function escapeClosesPane(event, { search = '', openSlotId = null, root = null } = {}) {
  if (event?.key !== 'Escape' || event.defaultPrevented || event.isComposing) return false;
  if (openSlotId) return false;
  const target = event.target;
  if (search && target?.closest?.('.crafting-browser-search')) return false;
  if (root?.querySelector?.('[aria-haspopup][aria-expanded="true"]')) return false;
  return true;
}

// The recipe's row is where the player opened the pane from, so closing it hands focus back there.
// A row a filter or page has left off the screen leaves focus where it is.
export function focusRecipeRow(root, recipeId) {
  if (!root || !recipeId) return false;
  const row = [...root.querySelectorAll('[data-recipe-id]')].find(
    (candidate) => candidate.dataset.recipeId === recipeId
  );
  const target = row?.querySelector?.('button, [tabindex]') ?? null;
  target?.focus?.();
  return Boolean(target);
}
