/**
 * What the collection pages and the column read from a character's collections. A recipe the
 * listing does not hold is never named or counted, and a redacted teaser is counted as a row only:
 * it is never craftable, never shopped for and never offered by name.
 */
import { MANAGER_COLOR_TOKEN_KEYS } from '../svelte/util/managerColorTokens.js';

import { readinessOf } from './craftingLibraryFilters.js';
import { scopeSummaries } from './recipeScopeList.js';

/** How many recipes Add recipes lists at once; a search reaches the rest. */
export const ADDABLE_SHOWN = 7;

const redacted = (summary) => summary?.redaction?.redacted === true;

/** A new collection's first colour: the next in the palette by how many there are. */
export const nextCollectionColour = (collections) =>
  MANAGER_COLOR_TOKEN_KEYS[(collections?.length ?? 0) % MANAGER_COLOR_TOKEN_KEYS.length];

/** The column's rows: each collection with how many of its recipes the listing holds. */
export function collectionRows(collections, summaries) {
  return (Array.isArray(collections) ? collections : []).map((collection) => ({
    id: collection.id,
    name: collection.name,
    icon: collection.icon,
    colour: collection.colour,
    count: scopeSummaries(summaries, collection.recipeIds).length,
  }));
}

/**
 * The page's figures over `held`, the collection's listed summaries: how many are craftable, of
 * how many, and the ids "Shop for" adds, those not craftable and not already on the list.
 */
export function collectionFacts(held, shoppingIds = []) {
  const listed = new Set(shoppingIds);
  return {
    craftable: held.filter((summary) => readinessOf(summary) === 'craftable').length,
    total: held.length,
    toShop: held
      .filter(
        (summary) =>
          !redacted(summary) && readinessOf(summary) !== 'craftable' && !listed.has(summary.id)
      )
      .map((summary) => summary.id),
  };
}

/** The recipes Add recipes offers for `query`, in library order: only ones the player can name. */
export function addableRecipes(summaries, query = '') {
  const needle = String(query).trim().toLowerCase();
  return (Array.isArray(summaries) ? summaries : [])
    .filter((summary) => !redacted(summary))
    .filter((summary) =>
      String(summary?.name ?? '')
        .toLowerCase()
        .includes(needle)
    )
    .slice(0, ADDABLE_SHOWN);
}
