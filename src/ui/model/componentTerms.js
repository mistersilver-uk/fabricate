/**
 * Recipes by the components they use or make, over the listing's component index. A term is a
 * component, `{ kind: 'component', id }`, or a category, `{ kind: 'category', id, own, except }`:
 * a category counts as one term, met by any member, `own` keeps only the members held, and
 * `except` the members unticked inside it. A redacted recipe names no component, so it meets no
 * term. The tree is built once per index array.
 */
import { isGeneralComponentCategory } from '../../utils/componentCategories.js';
import { normalizeTag } from '../../utils/scalars.js';

import { readinessGroupOf } from './craftingLibraryOrder.js';

export const TERM_MODES = Object.freeze(['any', 'all']);

const rankOf = (value) => (Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER);
const nodeIdOf = (...parts) => `cat:${parts.map((part) => encodeURIComponent(part)).join('/')}`;
const under = (id, top) => id !== top && id.startsWith(`${top}/`);

function placeOf(entry) {
  const sub = normalizeTag(entry.category);
  const parent = String(entry.categoryParent ?? '').trim();
  const label = String(entry.categoryLabel || entry.category || '').trim();
  if (!parent)
    return { top: normalizeTag(label) || sub, topName: label, general: isGeneral(entry) };
  return { top: normalizeTag(parent), topName: parent, sub, subName: label, general: false };
}
const isGeneral = (entry) => isGeneralComponentCategory(entry.category) || !entry.category;

function nodeOf(nodes, id, name, parentId, general) {
  if (!nodes.has(id)) {
    nodes.set(id, { id, name, parentId, general, rank: Infinity, childIds: [], componentIds: [] });
    if (parentId) nodes.get(parentId).childIds.push(id);
  }
  return nodes.get(id);
}

const byPlace = (left, right) =>
  left.general - right.general || left.rank - right.rank || left.name.localeCompare(right.name);

const shapes = new WeakMap();

/**
 * `{ tops, nodes, components }`: the top category ids in drawn order, General last; every
 * category by id with its `childIds`, its own `componentIds` and `memberIds`, all beneath it; and
 * each index entry by id.
 */
export function componentTreeShape(index) {
  const list = Array.isArray(index) ? index : [];
  if (shapes.has(list)) return shapes.get(list);
  const nodes = new Map();
  const components = new Map();
  for (const entry of list) {
    if (!entry?.id || components.has(entry.id)) continue;
    components.set(entry.id, entry);
    const place = placeOf(entry);
    const top = nodeOf(nodes, nodeIdOf(place.top), place.topName, '', place.general);
    const rank = rankOf(entry.categoryRank);
    const node = place.sub
      ? nodeOf(nodes, nodeIdOf(place.top, place.sub), place.subName, top.id, false)
      : top;
    node.rank = Math.min(node.rank, rank);
    if (node !== top) top.rank = Math.min(top.rank, rank - 0.5);
    node.componentIds.push(entry.id);
  }
  for (const node of nodes.values())
    node.childIds.sort((a, b) => byPlace(nodes.get(a), nodes.get(b)));
  const tops = [...nodes.values()].filter((node) => !node.parentId).sort(byPlace);
  const membersOf = (node) => [
    ...node.componentIds,
    ...node.childIds.flatMap((id) => membersOf(nodes.get(id))),
  ];
  for (const node of nodes.values()) node.memberIds = membersOf(node);
  const shape = { tops: tops.map((node) => node.id), nodes, components };
  if (Array.isArray(index)) shapes.set(index, shape);
  return shape;
}

const heldIn = (shape) => (id) => (shape.components.get(id)?.held ?? 0) > 0;

/** The components a term stands for now: a category's members, less its exceptions. */
export function termMembers(shape, term) {
  if (term?.kind !== 'category') return term?.id ? [term.id] : [];
  const held = heldIn(shape);
  const except = new Set(term.except);
  return (shape.nodes.get(term.id)?.memberIds ?? []).filter(
    (id) => !except.has(id) && (!term.own || held(id))
  );
}

/** A stable key for a term, for a tag's id and for telling two apart. */
export const termKey = (term) =>
  term.kind === 'category'
    ? `${term.own ? 'owned' : 'category'}:${term.id}|${(term.except ?? []).join(',')}`
    : `component:${term.id}`;

const isCategory = (term) => term?.kind === 'category';
const memberSets = (shape, terms) => terms.map((term) => new Set(termMembers(shape, term)));

/**
 * The terms the listing can still name: a component it lists, or a category it still draws. A
 * term for one it no longer names, deleted or no longer used by a shown recipe, is left out,
 * and comes back if the listing names it again.
 */
export const liveTerms = (shape, terms) =>
  (Array.isArray(terms) ? terms : []).filter((term) =>
    isCategory(term) ? shape.nodes.has(term.id) : shape.components.has(term?.id)
  );

/** Whether any term stands for the component `id`. */
export const componentTicked = (shape, terms, id) =>
  terms.some((term) => termMembers(shape, term).includes(id));

/** The category term that covers every one of `ids` under or at `nodeId`, if one does. */
function covering(terms, sets, nodeId, ids) {
  return terms.find((term, at) => {
    if (!isCategory(term) || !(term.id === nodeId || under(nodeId, term.id))) return false;
    return ids.every((id) => sets[at].has(id));
  });
}

// The ticks of the terms read once: each term's members, and every ticked component.
function ticksOf(shape, terms) {
  const sets = memberSets(shape, terms);
  return { sets, ticked: new Set(sets.flatMap((set) => [...set])) };
}

function tickWith(shape, terms, ticks, nodeId, own) {
  const ids = categoryIds(shape, nodeId, own);
  if (ids.length > 0 && covering(terms, ticks.sets, nodeId, ids)) return true;
  return ids.some((id) => ticks.ticked.has(id)) ? 'mixed' : false;
}

/** The members a category row ticks: every one, or those held while `own`. */
export function categoryIds(shape, nodeId, own) {
  const all = shape.nodes.get(nodeId)?.memberIds ?? [];
  return own ? all.filter(heldIn(shape)) : all;
}

/** A category row's tick: `true` when one term covers all it ticks, `'mixed'` when some are. */
export const categoryTick = (shape, terms, nodeId, own) =>
  tickWith(shape, terms, ticksOf(shape, terms), nodeId, own);

// `term` less `ids`, or gone once it would stand for nothing.
function without(shape, terms, term, ids) {
  const except = [...new Set([...(term.except ?? []), ...ids])];
  const next = { ...term, except };
  return terms.flatMap((entry) =>
    entry === term ? (termMembers(shape, next).length > 0 ? [next] : []) : [entry]
  );
}

const restore = (terms, term, ids) =>
  terms.map((entry) =>
    entry === term ? { ...term, except: term.except.filter((id) => !ids.includes(id)) } : entry
  );

/**
 * The terms after a press on component `id`: its own term goes, a category holding it keeps the
 * rest of its members, and a category that had left it out takes it back.
 */
export function toggleComponent(shape, terms, id) {
  if (terms.some((term) => !isCategory(term) && term.id === id)) {
    return terms.filter((term) => isCategory(term) || term.id !== id);
  }
  const holding = terms.find((term) => isCategory(term) && termMembers(shape, term).includes(id));
  if (holding) return without(shape, terms, holding, [id]);
  const leaving = terms.find((term) => isCategory(term) && (term.except ?? []).includes(id));
  return leaving ? restore(terms, leaving, [id]) : [...terms, { kind: 'component', id }];
}

/**
 * The terms after a press on category `nodeId`, `own` while the tree shows only what is held: a
 * term covering it is removed, or leaves it out when it is a parent's; otherwise the category
 * becomes one term, in place of the terms inside it.
 */
export function toggleCategory(shape, terms, nodeId, own) {
  const all = shape.nodes.get(nodeId)?.memberIds ?? [];
  const ids = categoryIds(shape, nodeId, own);
  const cover = covering(terms, memberSets(shape, terms), nodeId, ids);
  if (cover) {
    return cover.id === nodeId
      ? terms.filter((term) => term !== cover)
      : without(shape, terms, cover, all);
  }
  const parent = terms.find(
    (term) =>
      isCategory(term) &&
      under(nodeId, term.id) &&
      term.own === own &&
      term.except.some((id) => ids.includes(id))
  );
  if (parent) return restore(terms, parent, all);
  const inside = (term) =>
    isCategory(term) ? term.id === nodeId || under(term.id, nodeId) : all.includes(term.id);
  return [
    ...terms.filter((term) => !inside(term)),
    { kind: 'category', id: nodeId, own, except: [] },
  ];
}

const idsOf = (summary, key) => (Array.isArray(summary?.[key]) ? summary[key] : []);
const meets = (ids, set) => ids.some((id) => set.has(id));

/**
 * A predicate over summaries, or `null` with no terms. In `all` mode with two or more terms a
 * recipe uses every term; otherwise it uses or makes any of them.
 */
export function termMatcher(shape, terms, mode = 'any') {
  if (!Array.isArray(terms) || terms.length === 0) return null;
  const sets = memberSets(shape, terms);
  if (mode === 'all' && sets.length > 1) {
    return (summary) => sets.every((set) => meets(idsOf(summary, 'usesComponentIds'), set));
  }
  return (summary) => {
    const uses = idsOf(summary, 'usesComponentIds');
    const makes = idsOf(summary, 'makesComponentIds');
    return sets.some((set) => meets(uses, set) || meets(makes, set));
  };
}

const amountOf = (value) => (Number.isFinite(value) ? value : null);
const spelledOf = (parts) =>
  Array.isArray(parts)
    ? parts.map((part) => ({ id: String(part?.id), quantity: amountOf(part?.quantity) }))
    : null;

/**
 * How `summary` asks for component `id`: `{ id, quantity, alternativeTo, routeId, with, or }`,
 * each null where the listing gives none, such as an essence's component, which has no amount of
 * its own. `with` is the rest of a first choice's option, and `or` each other option, null where
 * the listing could not spell one out.
 */
function askedOf(summary, id) {
  const how = summary?.componentUses?.[id];
  return {
    id,
    quantity: amountOf(how?.quantity),
    alternativeTo: Array.isArray(how?.alternativeTo) ? how.alternativeTo : null,
    routeId: typeof how?.routeId === 'string' ? how.routeId : null,
    with: spelledOf(how?.with),
    or: Array.isArray(how?.or) ? how.or.map(spelledOf) : [],
  };
}

/** How many of made component `id` a recipe gives, `{ id, quantity, always }`. */
function givenOf(summary, id) {
  const how = summary?.componentMakes?.[id];
  return { id, quantity: amountOf(how?.quantity), always: how?.always === true };
}

/**
 * A reader of what a recipe has of the terms: `{ met, used, asked, instead, made, given }`, how
 * many terms it uses, the ticked components it uses and how it asks for each, whether it uses
 * them only in place of a first choice, and the ticked components it makes and how.
 */

export function termRelation(shape, terms) {
  const sets = memberSets(shape, terms);
  const any = new Set(sets.flatMap((set) => [...set]));
  return (summary) => {
    const uses = idsOf(summary, 'usesComponentIds');
    const used = uses.filter((id) => any.has(id));
    const asked = used.map((id) => askedOf(summary, id));
    const made = idsOf(summary, 'makesComponentIds').filter((id) => any.has(id));
    return {
      met: sets.filter((set) => meets(uses, set)).length,
      used,
      asked,
      instead: asked.length > 0 && asked.every((how) => how.alternativeTo && !how.routeId),
      made,
      given: made.map((id) => givenOf(summary, id)),
    };
  };
}

/**
 * `sorted` in groups by what each recipe has of the terms, each `{ key, kind: 'component',
 * relation, recipes, craftable }`: with one term, those that use it, then those that can use it
 * only in place of a first choice, then those that only make it; with several, by how many they
 * use, most first, then those that only make one. A recipe kept on the page after it stopped
 * matching comes last, as no longer matching: one `stillMatches(recipe)` denies, the row being
 * what the page last drew, or one that neither uses nor makes a term.
 */
export function groupByTerms(sorted, shape, terms, stillMatches = () => true) {
  const relationOf = termRelation(shape, terms);
  const total = terms.length;
  const one = total === 1 && !isCategory(terms[0]);
  const groups = new Map();
  for (const recipe of sorted) {
    const { met, instead, made } = relationOf(recipe);
    const gone = !stillMatches(recipe) || (met === 0 && made.length === 0);
    const alternative = total === 1 && met > 0 && instead;
    const relation = gone
      ? { kind: 'gone' }
      : met === 0
        ? { kind: 'makes', one }
        : total > 1
          ? { kind: 'count', met, total }
          : { kind: alternative ? 'instead' : 'uses', one };
    const key = gone ? 'gone' : met === 0 ? 'makes' : total > 1 ? `uses:${met}` : relation.kind;
    const rank = gone ? total + 2 : met === 0 ? total + 1 : total - met + (alternative ? 0.5 : 0);
    if (!groups.has(key)) groups.set(key, { key, kind: 'component', relation, rank, recipes: [] });
    groups.get(key).recipes.push(recipe);
  }
  return [...groups.values()]
    .sort((left, right) => left.rank - right.rank)
    .map(({ rank, ...group }) => ({
      ...group,
      craftable: group.recipes.filter((item) => readinessGroupOf(item) === 'craftable').length,
    }));
}

/** How many recipes of `pool` use or make each component, or only use it with `usesOnly`. */
export function componentRecipeCounts(pool, usesOnly = false) {
  const counts = new Map();
  for (const summary of Array.isArray(pool) ? pool : []) {
    const ids = new Set(idsOf(summary, 'usesComponentIds'));
    if (!usesOnly) for (const id of idsOf(summary, 'makesComponentIds')) ids.add(id);
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

const SUGGESTED_COMPONENTS = 3;

/**
 * Up to three components whose name holds `query` (two letters or more), not yet ticked, each with
 * how many of `pool` the filter would list once it joins `terms` in `mode`. `pool` is the library
 * as every filter but the search and the components leaves it, so a count is what pressing the
 * suggestion shows, and a component that would list nothing is never offered.
 */
export function suggestComponents(shape, terms, mode, query, pool) {
  const words = String(query ?? '')
    .trim()
    .toLocaleLowerCase();
  if (words.length < 2) return [];
  const candidates = [...shape.components.values()]
    .filter(
      (entry) =>
        String(entry.name).toLocaleLowerCase().includes(words) &&
        !componentTicked(shape, terms, entry.id)
    )
    .sort((left, right) => String(left.name).localeCompare(String(right.name)));
  // One pass over the pool says which components a chip could list at all. Under All a recipe must
  // meet the chosen terms too, so the pool narrows to those first.
  const together = mode === 'all' && terms.length > 0;
  const meetsChosen = together ? termMatcher(shape, terms, 'all') : null;
  const within = meetsChosen ? pool.filter(meetsChosen) : pool;
  const named = componentRecipeCounts(within, together);
  const offered = [];
  for (const entry of candidates) {
    if (offered.length === SUGGESTED_COMPONENTS) break;
    if (!named.get(entry.id)) continue;
    const matches = termMatcher(shape, toggleComponent(shape, terms, entry.id), mode);
    const count = matches ? pool.filter(matches).length : 0;
    if (count > 0) offered.push({ id: entry.id, name: String(entry.name), count });
  }
  return offered;
}

/** Whether a component shows: it matches `query` by name or category, else is held or ticked. */
function visibleIds(shape, ticked, { query, owned }) {
  const words = String(query ?? '')
    .trim()
    .toLocaleLowerCase();
  const held = heldIn(shape);
  const pathOf = (entry) => {
    const place = placeOf(entry);
    return [entry.name, place.topName, place.subName].filter(Boolean).join('/');
  };
  return new Set(
    [...shape.components.values()]
      .filter((entry) =>
        words
          ? pathOf(entry).toLocaleLowerCase().includes(words)
          : !owned || held(entry.id) || ticked.has(entry.id)
      )
      .map((entry) => entry.id)
  );
}

/**
 * The tree to draw, in drawn order: `{ rows, tops, checkedIds, mixedIds }`. A category row is
 * `{ id, parentId, kind: 'category', name, count }`, `count` the members it ticks, and a component
 * row `{ id, parentId, kind: 'component', componentId, name, img, held }`, ids prefixed `item:`.
 * A category draws while a component under it shows; a search ignores `owned`.
 */
export function componentTreeRows(shape, terms, { query = '', owned = false } = {}) {
  const searching = String(query ?? '').trim() !== '';
  const own = owned && !searching;
  const ticks = ticksOf(shape, terms);
  const shown = visibleIds(shape, ticks.ticked, { query, owned: own });
  const rows = [];
  const checkedIds = [];
  const mixedIds = [];
  const walk = (node) => {
    if (node.memberIds.every((id) => !shown.has(id))) return;
    const tick = tickWith(shape, terms, ticks, node.id, own);
    if (tick === true) checkedIds.push(node.id);
    else if (tick === 'mixed') mixedIds.push(node.id);
    rows.push({
      id: node.id,
      parentId: node.parentId,
      kind: 'category',
      name: node.name,
      count: categoryIds(shape, node.id, own).length,
    });
    for (const id of node.componentIds) {
      if (!shown.has(id)) continue;
      const entry = shape.components.get(id);
      if (ticks.ticked.has(id)) checkedIds.push(`item:${id}`);
      rows.push({
        id: `item:${id}`,
        parentId: node.id,
        kind: 'component',
        componentId: id,
        name: entry.name,
        img: entry.img ?? '',
        held: entry.held ?? 0,
      });
    }
    for (const child of node.childIds) walk(shape.nodes.get(child));
  };
  for (const id of shape.tops) walk(shape.nodes.get(id));
  const tops = shape.tops.filter((id) => rows.some((row) => row.id === id));
  return { rows, tops, checkedIds, mixedIds, own, count: shown.size };
}
