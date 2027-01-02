/**
 * The recipe library's category tree: one section per crafting system, built from the listing's
 * `category`, `categoryParent` and `categoryRank`, so two systems' same-named categories never
 * merge. A row id is `system/category`, `system/category/subcategory`, or `system/category/` for
 * "Directly in" a category that has subcategories too; each part is URI-encoded. A ticked row
 * stands for everything beneath it. A teaser is placed only where its row already names it.
 */
import { GENERAL_RECIPE_CATEGORY as GENERAL } from '../../utils/recipeCategories.js';
import { normalizeTag } from '../../utils/scalars.js';

const rankOf = (value) => (Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER);
const topIdOf = (systemId, key) => `${encodeURIComponent(systemId)}/${encodeURIComponent(key)}`;

/** Where a summary sits, `{ top, sub }` keys, or null when it is in no category the row names. */
function placeOf(summary) {
  const key = normalizeTag(summary?.category);
  if (!key || !summary?.systemId) return null;
  const redaction = summary.redaction;
  if (redaction?.redacted) {
    if ((redaction.hiddenFields ?? []).includes('category')) return null;
    // The row names a filed category by its label, and files a General one by saying nothing.
    if (key !== GENERAL && !String(summary.categoryLabel ?? '').trim()) return null;
  }
  const parent = key === GENERAL ? '' : normalizeTag(summary.categoryParent);
  return parent ? { top: parent, sub: key } : { top: key, sub: '' };
}

/** The row ids a summary belongs to: its category's and its subcategory's or "Directly in" row. */
export function categoryMembership(summary) {
  const place = placeOf(summary);
  if (!place) return [];
  const top = topIdOf(summary.systemId, place.top);
  return [top, `${top}/${place.sub ? encodeURIComponent(place.sub) : ''}`];
}

/** Whether a summary is in any of the ticked rows. */
export function matchesCategories(summary, ticked) {
  const wanted = ticked instanceof Set ? ticked : new Set(ticked);
  return categoryMembership(summary).some((id) => wanted.has(id));
}

/** Whether a row id belongs to `systemId`, compared encoded, so a malformed id is in no system. */
export const inSystem = (id, systemId) =>
  String(id).split('/', 1)[0] === encodeURIComponent(String(systemId ?? ''));

/** The ticks that stay when `systemId` is chosen: its own, or every tick when none is. */
export const ticksForSystem = (ticked, systemId) =>
  (Array.isArray(ticked) ? ticked : []).filter((id) => !systemId || inSystem(id, systemId));

function collectSystems(summaries) {
  const systems = new Map();
  for (const summary of summaries) {
    const place = placeOf(summary);
    if (!place) continue;
    const system = systems.get(summary.systemId) ?? {
      name: String(summary.systemName ?? ''),
      tops: new Map(),
    };
    systems.set(summary.systemId, system);
    const rank = rankOf(summary.categoryRank);
    const top = system.tops.get(place.top) ?? {
      name: '',
      rank: Infinity,
      own: false,
      subs: new Map(),
    };
    system.tops.set(place.top, top);
    if (place.sub) {
      if (!top.own) top.rank = Math.min(top.rank, rank - 0.5);
      top.name ||= String(summary.categoryParent);
      if (!top.subs.has(place.sub)) {
        top.subs.set(place.sub, { name: String(summary.categoryLabel || summary.category), rank });
      }
    } else {
      top.own = true;
      top.rank = rank;
      top.name = String(summary.categoryLabel || summary.category);
    }
  }
  return systems;
}

const byPlace = ([leftKey, left], [rightKey, right]) =>
  (leftKey === GENERAL) - (rightKey === GENERAL) ||
  left.rank - right.rank ||
  left.name.localeCompare(right.name);

function sectionOf(systemId, system, nodes) {
  const rows = [];
  const add = (row) => {
    rows.push(row);
    nodes.set(row.id, { ...row, systemId, systemName: system.name, childIds: [] });
    if (row.parentId) nodes.get(row.parentId).childIds.push(row.id);
  };
  for (const [key, top] of [...system.tops].sort(byPlace)) {
    const id = topIdOf(systemId, key);
    add({ id, parentId: '', kind: 'top', name: top.name, parentName: '' });
    for (const [subKey, sub] of [...top.subs].sort(byPlace)) {
      add({
        id: `${id}/${encodeURIComponent(subKey)}`,
        parentId: id,
        kind: 'child',
        name: sub.name,
        parentName: top.name,
      });
    }
    if (top.own && top.subs.size > 0) {
      add({ id: `${id}/`, parentId: id, kind: 'direct', name: top.name, parentName: top.name });
    }
  }
  return { systemId, systemName: system.name, rows };
}

const shapes = new WeakMap();

/**
 * The tree's shape over the listing, built once per listing array: `sections`, one per system A to
 * Z, each `{ systemId, systemName, rows }` in drawn order, and `nodes`, every row by id with its
 * `childIds`. A category draws only while a recipe the player sees is in it; General is last.
 */
export function categoryTreeShape(summaries) {
  const list = Array.isArray(summaries) ? summaries : [];
  if (shapes.has(list)) return shapes.get(list);
  const nodes = new Map();
  const sections = [...collectSystems(list)]
    .sort(([, left], [, right]) => left.name.localeCompare(right.name))
    .map(([systemId, system]) => sectionOf(systemId, system, nodes));
  const shape = { sections, nodes };
  if (Array.isArray(summaries)) shapes.set(summaries, shape);
  return shape;
}

/** Each row's `{ craftable, total }` over `pool`; `isCraftable` decides the first. */
export function categoryCounts(pool, isCraftable) {
  const counts = new Map();
  for (const summary of Array.isArray(pool) ? pool : []) {
    const craftable = isCraftable(summary) ? 1 : 0;
    for (const id of categoryMembership(summary)) {
      const count = counts.get(id) ?? { craftable: 0, total: 0 };
      count.craftable += craftable;
      count.total += 1;
      counts.set(id, count);
    }
  }
  return counts;
}

/** The ticked ids the tree still draws; the others read as none and return when drawn again. */
export const offeredCategories = (shape, ticked) =>
  (Array.isArray(ticked) ? ticked : []).filter((id) => shape.nodes.has(id));

/** A row's tick: `true` when it or its parent is ticked, `'some'` when only children are. */
export function categoryTickState(shape, ticked, id) {
  const set = ticked instanceof Set ? ticked : new Set(ticked);
  const node = shape.nodes.get(id);
  if (set.has(id) || (node?.parentId && set.has(node.parentId))) return true;
  return node?.childIds.some((child) => set.has(child)) ? 'some' : false;
}

/**
 * The ticks after a press on `id`. Ticking a category covers all of it, and ticking the last of
 * its rows ticks the category; unticking one row of a ticked category leaves its others ticked.
 */
export function toggleCategory(shape, ticked, id) {
  const list = Array.isArray(ticked) ? ticked : [];
  const node = shape.nodes.get(id);
  if (!node) return list;
  const parent = shape.nodes.get(node.parentId);
  if (categoryTickState(shape, list, id) === true) {
    if (list.includes(id)) return list.filter((entry) => entry !== id);
    return [
      ...list.filter((entry) => entry !== parent.id),
      ...parent.childIds.filter((child) => child !== id),
    ];
  }
  const out = [...list.filter((entry) => !node.childIds.includes(entry)), id];
  if (!parent || parent.childIds.some((child) => !out.includes(child))) return out;
  return [...out.filter((entry) => !parent.childIds.includes(entry)), parent.id];
}

/**
 * The sections to draw for one system, or every system with `systemId` null: each row with its
 * counts and `muted` while it counts nothing and is not ticked, with the section's `checkedIds`
 * and `mixedIds`.
 */
export function categoryTreeSections(shape, counts, ticked, systemId = null) {
  const set = new Set(ticked);
  return shape.sections
    .filter((section) => !systemId || section.systemId === systemId)
    .map((section) => {
      const state = (id) => categoryTickState(shape, set, id);
      const rows = section.rows.map((row) => {
        const count = counts.get(row.id) ?? { craftable: 0, total: 0 };
        return { ...row, ...count, muted: count.total === 0 && state(row.id) === false };
      });
      return {
        ...section,
        rows,
        checkedIds: rows.filter((row) => state(row.id) === true).map((row) => row.id),
        mixedIds: rows.filter((row) => state(row.id) === 'some').map((row) => row.id),
      };
    });
}
