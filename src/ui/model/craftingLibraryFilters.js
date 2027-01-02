/**
 * The recipe library's filters over listing summaries: the search, the crafting system, the
 * categories, Show and Time to make. Groups combine with AND. Inside Show, Craftable now and Almost
 * craftable combine with OR while Favourites narrows whatever they show; ticked categories and time
 * bands each combine with OR.
 * The components filter is `{ shape, terms, mode }` over the listing's component index and matches
 * as the By component page does, so a redacted summary, which names none, meets no term.
 * A summary with no known time, or a redacted one, falls in no band, so a teaser behaves the same
 * whatever it takes to make and never discloses its time or its gap through a filter or a count.
 */
import { termKey, termMatcher } from './componentTerms.js';
import { categoryCounts, matchesCategories } from './playerCategoryTree.js';

export const SHOW_OPTIONS = Object.freeze(['craftable', 'almost', 'favourites']);

// Each band holds the times above the previous band's limit up to its own, in minutes.
export const TIME_BANDS = Object.freeze(
  [0, 30, 60, 120, 240, 480, 1440, 4320, 10_080, Infinity].map((max) =>
    Object.freeze({ id: Number.isFinite(max) ? String(max) : 'longer', max })
  )
);

const BAND_IDS = new Set(TIME_BANDS.map((band) => band.id));
const AVAILABLE = 'available';

export const NO_LIBRARY_FILTERS = Object.freeze({
  search: '',
  systemId: null,
  categories: Object.freeze([]),
  show: Object.freeze([]),
  times: Object.freeze([]),
  components: null,
});

/** The band a summary's `durationMinutes` falls in, or null for an unknown or withheld time. */
export function timeBandOf(durationMinutes) {
  if (typeof durationMinutes !== 'number' || !(durationMinutes >= 0)) return null;
  return TIME_BANDS.find((band) => durationMinutes <= band.max).id;
}

/** A summary's band; a redacted one falls in none, whatever it carries. */
const bandOfSummary = (summary) =>
  summary?.redaction?.redacted ? null : timeBandOf(summary?.durationMinutes);

/** Show ticks in their canonical order, unknown ones dropped. */
export function normalizeShow(keys) {
  const wanted = new Set(Array.isArray(keys) ? keys : []);
  return SHOW_OPTIONS.filter((key) => wanted.has(key));
}

/** Time band ids in band order, unknown ones dropped. */
export function normalizeTimeBands(ids) {
  const wanted = new Set(Array.isArray(ids) ? ids : []);
  return TIME_BANDS.map((band) => band.id).filter((id) => wanted.has(id) && BAND_IDS.has(id));
}

/** Whether any filter or the search narrows the list. */
export function filtersActive(filters) {
  return Boolean(
    String(filters?.search ?? '').trim() ||
    filters?.systemId ||
    filters?.categories?.length ||
    filters?.show?.length ||
    filters?.times?.length ||
    filters?.components?.terms?.length
  );
}

/** What a summary is ready for: `craftable`, `almost`, or null. A redacted one is never either. */
export function readinessOf(summary) {
  if (summary?.redaction?.redacted) return null;
  if (summary?.browseStatus === AVAILABLE) return 'craftable';
  return summary?.requirementGap?.almost === true ? 'almost' : null;
}

/** The filters read once per pass, so each summary costs only its own comparisons. */
function prepare(filters, favourites) {
  const all = { ...NO_LIBRARY_FILTERS, ...filters };
  return {
    query: String(all.search ?? '')
      .trim()
      .toLowerCase(),
    ready: all.show.filter((key) => key !== 'favourites'),
    favouritesOnly: all.show.includes('favourites'),
    favourites: favourites instanceof Set ? favourites : new Set(favourites),
    systemId: all.systemId,
    categories: new Set(all.categories),
    times: all.times,
    components: all.components?.terms?.length
      ? termMatcher(all.components.shape, all.components.terms, all.components.mode)
      : null,
  };
}

/** Per group, whether one summary passes it. */
function groupPasses(summary, pass) {
  return {
    search:
      !pass.query ||
      String(summary?.name ?? '')
        .toLowerCase()
        .includes(pass.query),
    ready: pass.ready.length === 0 || pass.ready.includes(readinessOf(summary)),
    favourites: !pass.favouritesOnly || pass.favourites.has(summary?.id),
    system: !pass.systemId || summary?.systemId === pass.systemId,
    category: pass.categories.size === 0 || matchesCategories(summary, pass.categories),
    time: pass.times.length === 0 || pass.times.includes(bandOfSummary(summary)),
    component: !pass.components || pass.components(summary),
  };
}

/**
 * The summaries every filter lets through, A to Z by name.
 *
 * @param {object[]} summaries
 * @param {object} filters `{ search, systemId, categories, show, times }`
 * @param {Iterable<string>} favourites The viewed character's favourite recipe ids.
 */
export function filterLibrary(summaries, filters, favourites = []) {
  const pass = prepare(filters, favourites);
  const listed = (Array.isArray(summaries) ? summaries : []).filter((summary) =>
    Object.values(groupPasses(summary, pass)).every(Boolean)
  );
  return listed.sort((left, right) =>
    String(left?.name ?? '').localeCompare(String(right?.name ?? ''))
  );
}

/**
 * Each category row's `{ craftable, total }`: the recipes every other filter lets through, the
 * ticked categories set aside, so a row counts what ticking it would list. Unsorted, one pass.
 */
export function countCategories(summaries, filters, favourites = []) {
  const pass = prepare({ ...filters, categories: [] }, favourites);
  const pool = (Array.isArray(summaries) ? summaries : []).filter((summary) =>
    Object.values(groupPasses(summary, pass)).every(Boolean)
  );
  return categoryCounts(pool, (summary) => readinessOf(summary) === 'craftable');
}

/**
 * How many recipes each option would list if it were chosen, with every other group kept: a system
 * replaces the system, a band replaces the ticked bands, and Craftable now or Almost craftable
 * replaces the other readiness tick while Favourites joins whatever is ticked. One pass.
 *
 * @returns {{ systems: { all: number, byId: Record<string, number> },
 *   show: Record<string, number>, times: { any: number, byBand: Record<string, number> } }}
 */
export function countFilterOptions(summaries, filters, favourites = []) {
  const pass = prepare(filters, favourites);
  const counts = {
    systems: { all: 0, byId: {} },
    show: Object.fromEntries(SHOW_OPTIONS.map((key) => [key, 0])),
    times: { any: 0, byBand: Object.fromEntries(TIME_BANDS.map((band) => [band.id, 0])) },
  };
  for (const summary of Array.isArray(summaries) ? summaries : []) {
    const passes = groupPasses(summary, pass);
    const failing = Object.keys(passes).filter((group) => !passes[group]);
    if (failing.length > 1) continue;
    const onlyWaives = (group) => failing.length === 0 || failing[0] === group;
    if (onlyWaives('system')) {
      counts.systems.all += 1;
      const id = summary?.systemId;
      if (id) counts.systems.byId[id] = (counts.systems.byId[id] ?? 0) + 1;
    }
    const readiness = readinessOf(summary);
    if (readiness && onlyWaives('ready')) counts.show[readiness] += 1;
    if (pass.favourites.has(summary?.id) && onlyWaives('favourites')) counts.show.favourites += 1;
    if (onlyWaives('time')) {
      counts.times.any += 1;
      const band = bandOfSummary(summary);
      if (band) counts.times.byBand[band] += 1;
    }
  }
  return counts;
}

/** The distinct crafting systems the summaries belong to, `{ id, name }`, A to Z by name. */
export function listedSystems(summaries) {
  const byId = new Map();
  for (const summary of Array.isArray(summaries) ? summaries : []) {
    const id = summary?.systemId;
    if (id && !byId.has(id)) byId.set(id, { id, name: String(summary?.systemName ?? '') });
  }
  return [...byId.values()].sort((left, right) => left.name.localeCompare(right.name));
}

/**
 * Ticked bands as runs of neighbours, `{ from, to, ids }` with `from` and `to` indexes into
 * {@link TIME_BANDS}, so Instantaneous, 1 to 30 min and 30 min to 1 h read as one span.
 */
export function timeBandRuns(ids) {
  const ticked = new Set(normalizeTimeBands(ids));
  const runs = [];
  for (const [index, band] of TIME_BANDS.entries()) {
    if (!ticked.has(band.id)) continue;
    const last = runs.at(-1);
    if (last && last.to === index - 1) {
      last.to = index;
      last.ids.push(band.id);
    } else runs.push({ from: index, to: index, ids: [band.id] });
  }
  return runs;
}

/**
 * One removable tag per active filter value, as tokens and never text: each Show tick, the system,
 * each ticked category row, and one tag per run of neighbouring time bands. A category ticked whole
 * is one row, so it is one tag.
 *
 * @returns {{ kind: 'show'|'system'|'category'|'term'|'time', id: string, ids?: string[], term?: object }[]}
 */
export function activeFilterTags(filters) {
  const all = { ...NO_LIBRARY_FILTERS, ...filters };
  return [
    ...normalizeShow(all.show).map((id) => ({ kind: 'show', id })),
    ...(all.systemId ? [{ kind: 'system', id: all.systemId }] : []),
    ...all.categories.map((id) => ({ kind: 'category', id, ids: [id] })),
    ...(all.components?.terms ?? []).map((term) => ({ kind: 'term', id: termKey(term), term })),
    ...timeBandRuns(all.times).map((run) => ({
      kind: 'time',
      id: run.ids.join(','),
      ids: run.ids,
    })),
  ];
}

/**
 * `filters` with one thing taken off: a tag from {@link activeFilterTags}, the search
 * (`{ kind: 'search' }`), or both readiness ticks at once (`{ kind: 'ready' }`).
 */
export function withoutFilter(filters, tag) {
  const all = { ...NO_LIBRARY_FILTERS, ...filters };
  switch (tag?.kind) {
    case 'search': {
      return { ...all, search: '' };
    }
    case 'ready': {
      return { ...all, show: all.show.filter((id) => id === 'favourites') };
    }
    case 'show': {
      return { ...all, show: all.show.filter((id) => id !== tag.id) };
    }
    // Every ticked category belongs to the chosen system, so both go together.
    case 'system': {
      return { ...all, systemId: null, categories: [] };
    }
    case 'category': {
      return { ...all, categories: all.categories.filter((id) => !(tag.ids ?? []).includes(id)) };
    }
    // The id `all` takes every term, as a suggestion does.
    case 'term': {
      const terms = (all.components?.terms ?? []).filter(
        (term) => tag.id !== 'all' && termKey(term) !== tag.id
      );
      return { ...all, components: { ...all.components, terms } };
    }
    case 'time': {
      return { ...all, times: all.times.filter((id) => !(tag.ids ?? []).includes(id)) };
    }
    default: {
      return all;
    }
  }
}

const SUGGESTION_LIMIT = 4;

/**
 * What to take off to bring recipes back when nothing matches: each narrowing on its own, with how
 * many recipes the list would then hold, the ones that would still list nothing left out. The
 * count comes from the same filter that builds the list, so it never says more than the list would.
 *
 * @returns {{ tag: object, count: number }[]} At most four, in the order the filters read.
 */
export function filterSuggestions(summaries, filters, favourites = []) {
  const all = { ...NO_LIBRARY_FILTERS, ...filters };
  const drops = [
    ...(String(all.search ?? '').trim() ? [{ kind: 'search' }] : []),
    ...(all.show.some((id) => id !== 'favourites') ? [{ kind: 'ready' }] : []),
    ...(all.show.includes('favourites') ? [{ kind: 'show', id: 'favourites' }] : []),
    ...(all.systemId ? [{ kind: 'system', id: all.systemId }] : []),
    // Every ticked category goes at once, as the bands do.
    ...(all.categories.length > 0
      ? [{ kind: 'category', id: 'all', ids: [...all.categories] }]
      : []),
    ...(all.components?.terms?.length > 0 ? [{ kind: 'term', id: 'all' }] : []),
    // Every ticked band goes at once: two separate runs are one narrowing, not two.
    ...(all.times.length > 0
      ? [{ kind: 'time', id: 'all', ids: normalizeTimeBands(all.times) }]
      : []),
  ];
  return drops
    .map((tag) => ({
      tag,
      count: filterLibrary(summaries, withoutFilter(all, tag), favourites).length,
    }))
    .filter((suggestion) => suggestion.count > 0)
    .slice(0, SUGGESTION_LIMIT);
}

/** How many tags the filters draw, for the narrow layout's "Filters · N": the search is not one. */
export const libraryFilterCount = (filters) => activeFilterTags(filters).length;
