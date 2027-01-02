/**
 * What the workshop's shelves hold, from one listing: the crafting systems with how many of their
 * recipes are craftable, and the recipes each shelf names. A redacted recipe is never new and
 * never counted as craftable, so no shelf or count states what a teaser withholds.
 */
import { isNewlyLearned } from '../../systems/learnedWorldTime.js';

import { listedSystems, readinessOf } from './craftingLibraryFilters.js';
import { scopeSummaries } from './recipeScopeList.js';

const byName = (left, right) => String(left?.name ?? '').localeCompare(String(right?.name ?? ''));

const learnedAt = (summary) =>
  Number.isFinite(summary?.learnedAtWorld) ? summary.learnedAtWorld : -Infinity;

/** The recipes learned within the last 14 days of world time, the most recently learned first. */
export function newlyLearned(summaries, clock) {
  return (Array.isArray(summaries) ? summaries : [])
    .filter(
      (summary) =>
        summary?.redaction?.redacted !== true &&
        isNewlyLearned({
          learnedAtWorld: summary?.learnedAtWorld,
          now: clock?.now,
          secondsPerDay: clock?.secondsPerDay,
        })
    )
    .sort((left, right) => learnedAt(right) - learnedAt(left) || byName(left, right));
}

/**
 * The recipes this character has crafted that the listing still shows in full, latest first, each
 * once. `ids` come from the Journal, so a recipe the listing lacks or withholds is dropped and a
 * redacted teaser is never named. Each carries `craftedRank`, the higher the later.
 */
export function recentlyCrafted(summaries, ids) {
  const order = Array.isArray(ids) ? ids : [];
  const shown = scopeSummaries(summaries, order).filter(
    (summary) => summary.redaction?.redacted !== true
  );
  const rank = new Map(order.map((id, index) => [id, order.length - index]));
  return shown.map((summary) => ({ ...summary, craftedRank: rank.get(summary.id) }));
}

/** The recipes whose readiness is `kind` (`craftable` or `almost`), the favourites first. */
function ready(summaries, kind, favourites) {
  const mine = (summary) => (favourites.has(summary.id) ? 0 : 1);
  return summaries
    .filter((summary) => readinessOf(summary) === kind)
    .sort((left, right) => mine(left) - mine(right) || byName(left, right));
}

/** One card per system: its picture, words, and how many of its recipes are craftable. */
export function systemCards(summaries, systems) {
  const known = Array.isArray(systems) && systems.length > 0 ? systems : listedSystems(summaries);
  const counts = new Map();
  for (const summary of summaries) {
    const tally = counts.get(summary?.systemId) ?? { craftable: 0, total: 0 };
    tally.total += 1;
    if (readinessOf(summary) === 'craftable') tally.craftable += 1;
    counts.set(summary?.systemId, tally);
  }
  return known
    .filter((system) => counts.has(system.id))
    .map((system) => ({
      id: system.id,
      name: String(system.name ?? ''),
      description: String(system.description ?? ''),
      img: system.img ?? null,
      ...counts.get(system.id),
    }));
}

/**
 * The recipe library's counts for the column: how many recipes are craftable out of all the
 * listing holds, and the same for each system. The whole is the library's own count, so it holds
 * no recipe the library does not list, and a redacted recipe is never craftable.
 */
export function libraryCounts(summaries, systems) {
  const rows = Array.isArray(summaries) ? summaries : [];
  return {
    craftable: rows.filter((summary) => readinessOf(summary) === 'craftable').length,
    total: rows.length,
    systems: systemCards(rows, systems),
  };
}

/**
 * @param {object} input
 * @param {object[]} input.summaries The listing's summaries.
 * @param {object[]} [input.systems] The listing's system summaries.
 * @param {string[]} [input.favouriteIds] The character's favourites, in their order.
 * @param {string[]} [input.shoppingIds] The shopping list's recipe ids.
 * @param {string[]} [input.recentlyCraftedIds] The listing's crafted recipe ids, latest first.
 * @param {{ now?: number, secondsPerDay?: number }} [input.clock]
 */
export function workshopShelves({
  summaries = [],
  systems = [],
  favouriteIds = [],
  shoppingIds = [],
  recentlyCraftedIds = [],
  clock = null,
}) {
  const rows = Array.isArray(summaries) ? summaries : [];
  const favourites = new Set(favouriteIds);
  return {
    systems: systemCards(rows, systems),
    favourites: scopeSummaries(rows, favouriteIds),
    craftable: ready(rows, 'craftable', favourites),
    almost: ready(rows, 'almost', favourites),
    newly: newlyLearned(rows, clock),
    crafted: recentlyCrafted(rows, recentlyCraftedIds),
    shopping: scopeSummaries(rows, shoppingIds),
  };
}
