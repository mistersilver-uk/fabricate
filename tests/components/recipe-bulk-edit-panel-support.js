/** Fixtures and focus helpers for the recipe bulk-edit panel's mounted suite. */
import { flushSync } from '../../node_modules/svelte/src/index-client.js';

/** The books in the shape the PROJECTION actually emits. */
export const BOOKS = [
  {
    id: 'book-alchemy',
    originItemUuid: 'Item.alchemy',
    resolvedName: 'Alchemist Primer',
    resolvedImg: 'icons/svg/item-bag.svg',
    derivedType: 'Book',
    recipeIds: [],
    linkMissing: false,
    recipes: [],
    learnedByCount: 0,
  },
  {
    id: 'book-forge',
    originItemUuid: 'Item.forge',
    resolvedName: 'Forge Manual',
    resolvedImg: 'icons/svg/item-bag.svg',
    derivedType: 'Scroll',
    recipeIds: [],
    linkMissing: false,
    recipes: [],
    learnedByCount: 0,
  },
];

/**
 * The basis-aware membership the manager root derives from the SELECTED projected rows'
 * `recipeItemIds`: over a selection of three, the Primer holds two of them and the Manual
 * holds none. Both books' own `recipeIds` are empty above, so these numbers are reachable
 * only through the map.
 */
export const MEMBERSHIP = new Map([['book-alchemy', 2]]);

// The second tier is deliberately UNNAMED.
export const TIERS = [
  { id: 'tier-easy', name: 'Easy', dc: 8 },
  { id: 'tier-unnamed', name: '', dc: 18 },
];

/** Activate a control the way a KEYBOARD user does: focus it, then press it. */
export function press(node) {
  node.focus();
  node.click();
  flushSync();
}

/** Drain the microtask queue so a `queueMicrotask`-deferred focus hop has run. */
export async function settleFocus() {
  await Promise.resolve();
  await Promise.resolve();
}

/** What holds focus, as a SHORT STRING. */
export function focusHolder() {
  const active = document.activeElement;
  if (!active || active === document.body) return 'document.body';
  const name = controlName(active);
  return active.isConnected === false ? `detached ${name}` : name;
}

function controlName(node) {
  const unstage = node.getAttribute?.('data-recipe-bulk-book-unstage');
  if (unstage) return `unstage ${unstage}`;
  for (const [attribute, name] of [
    ['data-recipe-bulk-book-add', 'add'],
    ['data-recipe-bulk-book-remove', 'remove'],
    ['data-recipe-bulk-book-clear-pick', 'clear pick'],
  ]) {
    if (node.hasAttribute?.(attribute)) return name;
  }
  if (node.classList?.contains?.('fab-bulk-book-trigger')) return 'trigger';
  return `<${String(node.tagName ?? 'unknown').toLowerCase()}>`;
}

// ── The book axis ────────────────────────────────────────────────────────────────
export const bookTrigger = (root) => root.querySelector('.fab-bulk-book-trigger');
export const pickCard = (root) => root.querySelector('[data-recipe-bulk-book-pick]');
export const addButton = (root) => root.querySelector('[data-recipe-bulk-book-add]');
export const removeButton = (root) => root.querySelector('[data-recipe-bulk-book-remove]');
export const stagedList = (root) => root.querySelector('[data-recipe-bulk-books-staged]');
export const stagedRow = (root, id) => root.querySelector(`[data-bulk-book="${id}"]`);
export const stagedState = (root, id) => stagedRow(root, id)?.getAttribute('data-bulk-book-state');
export const stagedIds = (root) =>
  [...root.querySelectorAll('[data-bulk-book]')].map((row) => row.getAttribute('data-bulk-book'));

/** Open the picker popover and click one book's option row by id. */
export function pickBook(root, bookId) {
  press(bookTrigger(root));
  press(root.querySelector(`[data-popover-option="${bookId}"]`));
}

/** Pick a book and press one of its two actions — the whole gesture, as a GM performs it. */
export function stageBook(root, bookId, op) {
  pickBook(root, bookId);
  press(op === 'add' ? addButton(root) : removeButton(root));
}

// The segmented axes render REAL radios.
export function chooseSegment(root, axis, value) {
  root
    .querySelector(`[data-recipe-bulk-${axis}-option="${value}"] input`)
    .dispatchEvent(new globalThis.Event('change', { bubbles: true }));
  flushSync();
}

export const FULL_IMPACT = {
  deletable: 3,
  deletableIds: ['r1', 'r2', 'r3'],
  recipeItemsAffected: 2,
  recipeItemIds: ['book-alchemy', 'book-forge'],
  learnersAffected: 4,
  learnerIds: ['a1', 'a2', 'a3', 'a4'],
};
