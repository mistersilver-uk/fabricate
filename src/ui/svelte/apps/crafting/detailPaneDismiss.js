import { isTextControl, modalIsOpen } from '../../util/backNavigationInput.js';

// The browser-side facts behind closing the crafting details pane: whether an Escape press is free
// for the pane, and where focus goes after the pane or its run summary has closed.

// The open page's search: the lists' own field, or the workshop's Find any recipe.
const SEARCH_FIELD = ':is(.crafting-browser-search, .workshop-search)';
const searchInput = (root) => root?.querySelector?.(`:scope ${SEARCH_FIELD} input`) ?? null;

// An Escape that a layer above the pane already took, or that belongs to a control still open,
// is not the pane's. Only a modal counts: the scene's interact prompt takes no key.
// The search field keeps its own Escape while it holds text.
export function escapeIsFree(event, { search = '', root = null } = {}) {
  if (event?.key !== 'Escape' || event.defaultPrevented || event.isComposing) return false;
  if (search && event.target?.closest?.(SEARCH_FIELD)) return false;
  if (root?.querySelector?.('[aria-haspopup][aria-expanded="true"]')) return false;
  if (root?.ownerDocument?.querySelector?.('[data-manager-modal-overlay]')) return false;
  return true;
}

// The recipe's row is where the player opened the pane from, so closing it hands focus back there.
export function focusRecipeRow(root, recipeId, options = {}) {
  if (!root || !recipeId) return false;
  const row = [...root.querySelectorAll('[data-recipe-id]')].find(
    (candidate) => candidate.dataset.recipeId === recipeId
  );
  const target = row?.querySelector?.('button, [tabindex]') ?? null;
  target?.focus?.(options);
  return Boolean(target);
}

export function focusSearch(root, options = {}) {
  const input = searchInput(root);
  input?.focus?.(options);
  return Boolean(input);
}

// `/` jumps to the search. Only a key that reached the window (its focus is inside) is heard, and
// typing in a text control, an open menu or list, a modifier or an open modal keeps the key.
export function focusSearchOnSlash(event, root) {
  if (event?.key !== '/' || event.defaultPrevented || event.isComposing) return false;
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  if (isTextControl(event.target) || modalIsOpen(root?.ownerDocument)) return false;
  if (event.target?.closest?.('[role="listbox"], [role="menu"]')) return false;
  const input = searchInput(root);
  if (!input || input.closest('[inert]')) return false;
  event.preventDefault();
  input.focus();
  return true;
}

// On the shopping page the pane opened from a queue row's open button, which takes focus back.
function focusShoppingOpener(root, recipeId) {
  const target =
    [...(root?.querySelectorAll?.('[data-shopping-entry]') ?? [])].find(
      (candidate) => candidate.dataset.shoppingEntry === recipeId
    ) ?? null;
  target?.focus?.();
  return Boolean(target);
}

// A closed pane's opener, since a recipe can sit on several shelves, or its row when it is still
// listed, else the search field, so focus never falls to the page.
export function focusRowOrSearch(root, recipeId, opener = null) {
  const opened = opener?.isConnected && opener.closest('[data-recipe-id]');
  if (opened && opened.dataset.recipeId === recipeId) {
    opener.focus();
    return true;
  }
  return focusRecipeRow(root, recipeId) || focusShoppingOpener(root, recipeId) || focusSearch(root);
}

// After a shopping change is undone or its notice dismissed: the recipe's own row on either page,
// else the list's first row, Browse on an empty list, or the search field, so focus never falls away.
function focusListTarget(root, recipeId, options = {}) {
  const focusIf = (target) => {
    target?.focus?.(options);
    return Boolean(target);
  };
  const first = (selector) => focusIf(root?.querySelector?.(selector));
  const ofRecipe = (selector, key) =>
    focusIf(
      [...(root?.querySelectorAll?.(selector) ?? [])].find((node) => node.dataset[key] === recipeId)
    );
  return (
    ofRecipe('[data-shopping-entry]', 'shoppingEntry') ||
    ofRecipe('[data-shopping-remove]', 'shoppingRemove') ||
    focusRecipeRow(root, recipeId, options) ||
    first('[data-shopping-entry]') ||
    first('[data-shopping-browse]') ||
    focusSearch(root, options)
  );
}

// Where focus goes on a page opened from a control that is now gone.
export function focusOpenedPage(root) {
  return focusListTarget(root, null);
}

// By component's heading, where focus goes once a component's "Find recipes with" has opened it.
export function focusComponentsPage(root) {
  const heading = root?.querySelector?.(':scope [data-crafting-components] h2');
  heading?.focus?.();
  return Boolean(heading);
}

// Whether the details have replaced the page, as they do when one pane shows at a time. Nothing in a
// covered page can take focus.
export function pageIsCovered(root) {
  return root?.querySelector?.('[data-crafting-page]')?.hasAttribute('inert') === true;
}

export function focusPaneClose(root) {
  const close = root?.querySelector?.(':scope [data-crafting-detail-close]');
  close?.focus?.();
  return Boolean(close);
}

// A dismissed summary leaves the pane open on its recipe: the header's primary is the next stop,
// or the close button while that primary is disabled or unavailable. A busy primary keeps focus.
export function focusPaneControl(root) {
  const primary = root?.querySelector?.(
    ':scope [data-recipe-header] [data-crafting-craft], :scope [data-recipe-header] [data-crafting-continue]'
  );
  if (!primary || primary.disabled || primary.classList.contains('is-unavailable'))
    return focusPaneClose(root);
  primary.focus();
  return true;
}

// Where focus goes once the undo notice is answered: into the details while they cover the page.
export function focusAfterNotice(root, recipeId, options = {}) {
  return pageIsCovered(root) ? focusPaneControl(root) : focusListTarget(root, recipeId, options);
}
