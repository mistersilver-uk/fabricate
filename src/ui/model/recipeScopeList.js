/**
 * The list a scope page draws: the recipes its scope holds, narrowed by the page's search, ready
 * tab and filters, then sorted. A scope is a set of recipe ids, such as the favourites, and may
 * carry an order of its own that the sort `manual` keeps.
 */
import {
  activeFilterTags,
  filterLibrary,
  countFilterOptions,
  filterSuggestions,
  listedSystems,
} from './craftingLibraryFilters.js';
import { offeredCategory, playerCategoryOptions } from './playerCategoryFilter.js';

export const READY_TABS = Object.freeze(['all', 'craftable', 'almost']);
export const SCOPE_SORTS = Object.freeze(['manual', 'recent', 'name', 'craftable', 'shortest']);

export const NO_SCOPE_VIEW = Object.freeze({
  search: '',
  ready: 'all',
  systemId: null,
  category: null,
  times: Object.freeze([]),
  sort: 'manual',
});

/** The summaries a scope holds, in the scope's order; an id the listing no longer has is dropped. */
export function scopeSummaries(summaries, ids) {
  const byId = new Map((Array.isArray(summaries) ? summaries : []).map((item) => [item?.id, item]));
  return (Array.isArray(ids) ? ids : []).map((id) => byId.get(id)).filter(Boolean);
}

/** A stored system or category the scope no longer offers reads as none. */
export function effectiveView(view, held) {
  const systems = listedSystems(held);
  return {
    ...view,
    systemId: systems.some((system) => system.id === view.systemId) ? view.systemId : null,
    category: offeredCategory(playerCategoryOptions(held), view.category),
  };
}

const filtersOf = (view) => ({
  search: view.search,
  systemId: view.systemId,
  category: view.category,
  show: view.ready === 'all' ? [] : [view.ready],
  times: view.times,
});

const isCraftable = (summary) => summary?.browseStatus === 'available';
const minutesOf = (summary) =>
  summary?.redaction?.redacted || !(summary?.durationMinutes >= 0)
    ? Infinity
    : summary.durationMinutes;

// Seconds of world time; a recipe with no learn time reads as the oldest.
const learnedOf = (summary) =>
  Number.isFinite(summary?.learnedAtWorld) ? summary.learnedAtWorld : -Infinity;

const SORTERS = {
  name: () => 0,
  recent: (left, right) => learnedOf(right) - learnedOf(left),
  craftable: (left, right) => Number(isCraftable(right)) - Number(isCraftable(left)),
  shortest: (left, right) => minutesOf(left) - minutesOf(right),
};

/**
 * What the page lists for `view`, over `held`, the scope's summaries in its own order. `manual`
 * keeps that order; the others are A to Z within their key, `recent` being the most recently
 * learned first.
 */
export function scopeList(held, view) {
  const listed = filterLibrary(held, filtersOf(view));
  if (view.sort === 'manual') {
    const place = new Map(held.map((item, index) => [item.id, index]));
    return listed.sort((left, right) => place.get(left.id) - place.get(right.id));
  }
  return listed.sort(SORTERS[view.sort] ?? SORTERS.name);
}

/**
 * `listed` with each kept row (`{ item, at }`) back at the place it held, unless the scope holds
 * it again. Lowest place first, so each lands where it stood among those before it.
 */
export function withKeptRows(listed, kept, heldIds) {
  const rows = [...listed];
  const gone = kept.filter(({ item }) => !heldIds.has(item.id));
  for (const { item, at } of gone.sort((left, right) => left.at - right.at)) {
    rows.splice(at, 0, item);
  }
  return rows;
}

/** What to take off to bring recipes back when the page lists none, over the scope alone. */
export const scopeSuggestions = (held, view) => filterSuggestions(held, filtersOf(view));

/** The filters as the page reads them, for its active tags. */
export const scopeFilters = filtersOf;

/** How many recipes each system and time band would list, over the scope alone. */
export const scopeCounts = (held, view) => countFilterOptions(held, filtersOf(view));

/** How many of the Filters panel's groups narrow the list, for the button's count. */
export const scopeFilterCount = (view) =>
  activeFilterTags(filtersOf(view)).filter((tag) => tag.kind !== 'show').length;
