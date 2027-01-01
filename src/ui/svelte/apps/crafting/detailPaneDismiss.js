// The browser-side facts behind closing the crafting details pane: whether an Escape press is free
// for the pane, and where focus goes after the pane or its run summary has closed.

// An Escape that a layer above the pane already took, or that belongs to a control still open,
// is not the pane's. Only a modal counts: the scene's interact prompt takes no key.
// The search field keeps its own Escape while it holds text.
export function escapeIsFree(event, { search = '', root = null } = {}) {
  if (event?.key !== 'Escape' || event.defaultPrevented || event.isComposing) return false;
  if (search && event.target?.closest?.('.crafting-browser-search')) return false;
  if (root?.querySelector?.('[aria-haspopup][aria-expanded="true"]')) return false;
  if (root?.ownerDocument?.querySelector?.('[data-manager-modal-overlay]')) return false;
  return true;
}

// The recipe's row is where the player opened the pane from, so closing it hands focus back there.
export function focusRecipeRow(root, recipeId) {
  if (!root || !recipeId) return false;
  const row = [...root.querySelectorAll('[data-recipe-id]')].find(
    (candidate) => candidate.dataset.recipeId === recipeId
  );
  const target = row?.querySelector?.('button, [tabindex]') ?? null;
  target?.focus?.();
  return Boolean(target);
}

export function focusSearch(root) {
  const input = root?.querySelector?.(':scope .crafting-browser-search input') ?? null;
  input?.focus?.();
  return Boolean(input);
}

// A closed pane's row when it is still listed, else the search field, so focus never falls to the page.
export function focusRowOrSearch(root, recipeId) {
  return focusRecipeRow(root, recipeId) || focusSearch(root);
}

// A dismissed summary leaves the pane open on its recipe: the header's primary is the next stop,
// or the close button while that primary is disabled.
export function focusPaneControl(root) {
  const primary = root?.querySelector?.(
    ':scope [data-recipe-header] [data-crafting-craft], :scope [data-recipe-header] [data-crafting-continue]'
  );
  const target =
    primary && !primary.disabled
      ? primary
      : root?.querySelector?.(':scope [data-crafting-detail-close]');
  target?.focus?.();
  return Boolean(target);
}

// A stacked view (the window's floor and below) draws the pane below the list, so it is scrolled to
// once a recipe opens; reduced motion scrolls at once.
export const STACKED_MAX_WIDTH = 1024;

export function revealPane(root) {
  if (!root || root.clientWidth > STACKED_MAX_WIDTH) return false;
  const pane = root.querySelector('[data-crafting-detail]');
  const view = root.ownerDocument?.defaultView;
  const still = view?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
  pane?.scrollIntoView?.({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  return Boolean(pane);
}
