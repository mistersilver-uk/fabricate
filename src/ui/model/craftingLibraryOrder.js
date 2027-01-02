/**
 * The order and the groups of a recipe list, after its filters: the sort, then one group per
 * heading with the sort kept inside each. A redacted recipe has one rule everywhere: it ranks and
 * groups as "Check with your GM", its time is unknown, and it is never counted as craftable, so
 * neither its place, its group nor a count says what the teaser hides.
 */
import { GENERAL_RECIPE_CATEGORY as GENERAL } from '../../utils/recipeCategories.js';
import { normalizeTag } from '../../utils/scalars.js';
import { CRAFTING_BROWSE_STATUS as STATUS } from '../presenters/craftingBrowseStatus.js';
import { REQUIREMENT_GAP_KIND as GAP } from '../presenters/craftingRequirementGap.js';

export const LIBRARY_SORTS = Object.freeze(['name', 'craftable', 'favourites', 'shortest']);
export const LIBRARY_GROUPS = Object.freeze(['auto', 'category', 'system', 'readiness', 'none']);
// How close a recipe is, in the order its groups and Craftable first rank it.
export const READINESS_GROUPS = Object.freeze(['craftable', 'almost', 'tool', 'check', 'short']);

export const NO_ARRANGEMENT = Object.freeze({ sort: 'name', group: 'auto', folds: [] });

const TOOL_GAPS = new Set([GAP.TOOL, GAP.TOOLS]);

/** Which readiness group a summary heads under; anything the GM settles is `check`. */
export function readinessGroupOf(summary) {
  if (summary?.redaction?.redacted) return 'check';
  const status = summary?.browseStatus;
  if (status === STATUS.AVAILABLE) return 'craftable';
  if (status !== STATUS.MISSING_MATERIALS) return 'check';
  const gap = summary?.requirementGap;
  if (TOOL_GAPS.has(gap?.kind)) return 'tool';
  return gap?.almost === true ? 'almost' : 'short';
}

const nameOf = (summary) => String(summary?.name ?? '');
// One collator for every name comparison, ordering as `localeCompare` does with no options.
const NAME_COLLATOR = new Intl.Collator();
const byName = (left, right) => NAME_COLLATOR.compare(nameOf(left), nameOf(right));
const minutesOf = (summary) =>
  summary?.redaction?.redacted ||
  typeof summary?.durationMinutes !== 'number' ||
  !(summary.durationMinutes >= 0)
    ? Infinity
    : summary.durationMinutes;
const rankOf = (summary) => READINESS_GROUPS.indexOf(readinessGroupOf(summary));
const difference = (left, right) => (left === right ? 0 : left < right ? -1 : 1);

/** A sort's comparator, A to Z within its key; an unknown sort is A to Z. */
export function sortComparator(sort, favourites = []) {
  const favoured = favourites instanceof Set ? favourites : new Set(favourites);
  const keys = {
    craftable: rankOf,
    favourites: (summary) => (favoured.has(summary?.id) ? 0 : 1),
    shortest: minutesOf,
  };
  const key = keys[sort];
  return key ? (left, right) => difference(key(left), key(right)) || byName(left, right) : byName;
}

/** `summaries` in the sort's order, as a new array. */
export const sortRecipes = (summaries, sort, favourites = []) =>
  [...(Array.isArray(summaries) ? summaries : [])].sort(sortComparator(sort, favourites));

/** What Automatic groups by: no groups while no component filter is set up. */
export const automaticGroup = () => 'none';

const topCategoryOf = (summary) => {
  const key = normalizeTag(summary?.category);
  if (!key || key === GENERAL) return GENERAL;
  return normalizeTag(summary?.categoryParent) || key;
};

const systemCountOf = (summaries) => new Set(summaries.map((item) => item?.systemId)).size;

/**
 * The grouping `group` draws over `summaries`: Category with nothing filed draws none, and so
 * does Crafting system while the recipes shown come from one system.
 */
export function resolveGroup(group, summaries) {
  const chosen = LIBRARY_GROUPS.includes(group) ? group : 'auto';
  const resolved = chosen === 'auto' ? automaticGroup() : chosen;
  if (resolved === 'category' && summaries.every((item) => topCategoryOf(item) === GENERAL)) {
    return 'none';
  }
  if (resolved === 'system' && systemCountOf(summaries) < 2) return 'none';
  return resolved;
}

function groupKeyer(kind, { systems, categories, named }) {
  const systemAt = new Map(systems.map((system, index) => [system.id, index]));
  const systemName = new Map(systems.map((system) => [system.id, system.name]));
  const tops = categories.filter((option) => option.level === 0 && option.id !== GENERAL);
  const topAt = new Map(tops.map((option, index) => [option.id, index]));
  const topName = new Map(categories.map((option) => [option.id, option.name]));
  const place = (id) => systemAt.get(id) ?? systems.length;
  if (kind === 'system') {
    return (item) => ({
      key: `system:${item?.systemId}`,
      rank: place(item?.systemId),
      systemName: systemName.get(item?.systemId) ?? String(item?.systemName ?? ''),
    });
  }
  if (kind === 'category') {
    return (item) => {
      const top = topCategoryOf(item);
      return {
        key: `category:${item?.systemId}/${top}`,
        rank: place(item?.systemId) * 10_000 + (topAt.get(top) ?? tops.length),
        categoryName: topName.get(top) ?? String(item?.categoryParent || item?.categoryLabel || ''),
        systemName: named ? (systemName.get(item?.systemId) ?? '') : '',
      };
    };
  }
  return (item) => {
    const readiness = readinessGroupOf(item);
    return { key: `readiness:${readiness}`, rank: READINESS_GROUPS.indexOf(readiness), readiness };
  };
}

/**
 * The list's groups, each `{ key, kind, recipes, craftable }` with the heading's tokens
 * (`systemName`, `categoryName` or `readiness`), in heading order and with `sorted`'s order kept
 * inside each. Ungrouped, one group of kind `all` holds every recipe and draws no heading.
 *
 * @param {object[]} sorted The filtered recipes in their sort order.
 * @param {string} group One of {@link LIBRARY_GROUPS}.
 * @param {{ systems?: {id: string, name: string}[], categories?: object[] }} context
 *   The systems in order and the category options in tree order. A Category heading names its
 *   system while the recipes shown come from more than one.
 */
export function groupRecipes(sorted, group, context = {}) {
  const recipes = Array.isArray(sorted) ? sorted : [];
  const systems = context.systems ?? [];
  const kind = resolveGroup(group, recipes);
  const craftableIn = (list) =>
    list.filter((item) => readinessGroupOf(item) === 'craftable').length;
  if (kind === 'none')
    return [{ key: 'all', kind: 'all', recipes, craftable: craftableIn(recipes) }];
  const keyOf = groupKeyer(kind, {
    systems,
    categories: context.categories ?? [],
    named: systemCountOf(recipes) > 1,
  });
  const groups = new Map();
  for (const item of recipes) {
    const { key, ...heading } = keyOf(item);
    if (!groups.has(key)) groups.set(key, { key, kind, ...heading, recipes: [] });
    groups.get(key).recipes.push(item);
  }
  return [...groups.values()]
    .sort((left, right) => left.rank - right.rank)
    .map(({ rank, ...entry }) => ({ ...entry, craftable: craftableIn(entry.recipes) }));
}

/**
 * The list as drawn, one entry per heading and per recipe in reading order: `{ heading: group }`
 * or `{ recipe, group }`. A folded group draws its heading alone; an ungrouped list, no heading.
 */
export function listEntries(groups, folds = []) {
  const folded = new Set(folds);
  return groups.flatMap((group) => {
    if (group.kind === 'all') return group.recipes.map((recipe) => ({ recipe, group }));
    const heading = { heading: group };
    if (folded.has(group.key)) return [heading];
    return [heading, ...group.recipes.map((recipe) => ({ recipe, group }))];
  });
}
