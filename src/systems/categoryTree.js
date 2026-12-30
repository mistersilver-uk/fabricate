/**
 * The two-level tree of one category vocabulary: a record keyed by folded name beside the
 * vocabulary, `{parents: {[childKey]: parentKey}, disabled: [key], order: {[key]: number}}`.
 * `general` is implicit, top level, locked and never persisted. Writes take
 * `{vocabulary, tree, icons}` and answer `{ok: true, next, …}` or `{ok: false, code, details}`.
 */
import { normalizeCategoryIcon } from '../utils/categoryIcons.js';
// The tree serves both vocabularies; either shim binds the one shared implementation.
import {
  GENERAL_RECIPE_CATEGORY as GENERAL,
  normalizeCustomRecipeCategories as normalizeCustomCategoryNames,
  normalizeRecipeCategory as normalizeCategoryName,
} from '../utils/recipeCategories.js';
import { isPlainObject, normalizeTag, trimString } from '../utils/scalars.js';

const CONFLICT = Symbol('conflict');
const byCodeUnit = (a, b) => (a < b ? -1 : 1);
const sortedRecord = (map) => Object.fromEntries([...map].sort(([a], [b]) => byCodeUnit(a, b)));
const keyOfName = (name) => normalizeTag(normalizeCategoryName(name));
const refuse = (code, details = {}) => ({ ok: false, code, details });

/** @returns {{parents: {}, disabled: [], order: {}}} */
export function emptyCategoryTree() {
  return { parents: {}, disabled: [], order: {} };
}

/** A record's own entries by folded key, `valueOf` answering `undefined` to skip; two spellings
 * of one key disagreeing on the value fold to `CONFLICT`. */
function foldEntries(raw, valueOf) {
  const folded = new Map();
  if (!isPlainObject(raw)) return folded;
  for (const [rawKey, rawValue] of Object.entries(raw)) {
    const key = normalizeTag(rawKey);
    const value = valueOf(rawValue);
    if (!key || key === GENERAL || value === undefined) continue;
    folded.set(key, folded.has(key) && folded.get(key) !== value ? CONFLICT : value);
  }
  return folded;
}

const parentValue = (value) =>
  typeof value === 'string' && value.trim() ? normalizeTag(value) : undefined;
const orderValue = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** The folded keys a vocabulary names, `general` excluded, or `null` for an unknown basis. */
function knownKeys(vocabulary) {
  if (!Array.isArray(vocabulary)) return null;
  return new Set(normalizeCustomCategoryNames(vocabulary).map(normalizeTag));
}

/**
 * A stored tree as every reader takes it, judged against the raw input so the result is
 * idempotent and independent of key order. Keys naming no category are pruned only when
 * `vocabulary` is an array; `null` is an unknown basis.
 */
export function normalizeCategoryTree(raw, vocabulary = null) {
  const tree = isPlainObject(raw) ? raw : {};
  const known = knownKeys(vocabulary);
  const names = (key) => known === null || known.has(key);
  const children = new Set(
    isPlainObject(tree.parents) ? Object.keys(tree.parents).map(normalizeTag) : []
  );
  const parents = new Map();
  for (const [child, parent] of foldEntries(tree.parents, parentValue)) {
    if ([CONFLICT, GENERAL, child].includes(parent)) continue;
    if (!children.has(parent) && names(child) && names(parent)) parents.set(child, parent);
  }
  const order = new Map(
    [...foldEntries(tree.order, orderValue)].filter(([key, at]) => at !== CONFLICT && names(key))
  );
  const disabled = Array.isArray(tree.disabled) ? tree.disabled : [];
  const off = new Set(disabled.filter((key) => typeof key === 'string').map(normalizeTag));
  return {
    parents: sortedRecord(parents),
    disabled: [...off].filter((key) => key && key !== GENERAL && names(key)).sort(byCodeUnit),
    order: sortedRecord(order),
  };
}

const byName = (a, b) => a.name.localeCompare(b.name) || byCodeUnit(a.key, b.key);

/** One level in reading order: placed rows by `order`, then the rest alphabetically. */
function sortLevel(nodes, order) {
  return nodes.toSorted((a, b) => {
    if (a.placed !== b.placed) return a.placed ? -1 : 1;
    return (a.placed && order[a.key] - order[b.key]) || byName(a, b);
  });
}

function spellingGroups(vocabulary) {
  const groups = new Map();
  for (const name of normalizeCustomCategoryNames(vocabulary)) {
    const key = normalizeTag(name);
    groups.set(key, [...(groups.get(key) ?? []), name]);
  }
  return groups;
}

const generalNode = () => ({
  key: GENERAL,
  name: GENERAL,
  spellings: [GENERAL],
  parentKey: '',
  enabled: true,
  assignable: true,
  locked: true,
  placed: false,
  children: [],
});

/**
 * The tree as readers walk it: `roots` lists `general` first, then each level placed then
 * alphabetical, and `byKey` maps every folded key to its node. A node is `{key, name, spellings,
 * parentKey, enabled, assignable, locked, placed, children}`, `parentKey` `''` at the top level.
 */
export function categoryTreeView(vocabulary, tree) {
  const groups = spellingGroups(vocabulary);
  const normal = normalizeCategoryTree(tree, [...groups.keys()]);
  const off = new Set(normal.disabled);
  const byKey = new Map([[GENERAL, generalNode()]]);
  for (const [key, spellings] of groups) {
    const parentKey = Object.hasOwn(normal.parents, key) ? normal.parents[key] : '';
    const placed = Object.hasOwn(normal.order, key);
    const node = { key, name: spellings[0], spellings, parentKey, enabled: !off.has(key) };
    byKey.set(key, { ...node, assignable: false, locked: false, placed, children: [] });
  }
  const custom = [...byKey.values()].filter((node) => !node.locked);
  for (const node of custom) {
    const parent = node.parentKey ? byKey.get(node.parentKey) : null;
    node.assignable = node.enabled && (parent?.enabled ?? true);
    parent?.children.push(node);
  }
  for (const node of custom) node.children = sortLevel(node.children, normal.order);
  const roots = sortLevel(
    custom.filter((node) => !node.parentKey),
    normal.order
  );
  return { roots: [byKey.get(GENERAL), ...roots], byKey };
}

const nodeOf = (view, name) => view?.byKey?.get(keyOfName(name));
const flatNodes = (view) => view.roots.flatMap((node) => [node, ...node.children]);

/** Whether a record may be given this category now: listed, and it and its parent switched on. */
export function isCategoryAssignable(view, name) {
  return nodeOf(view, name)?.assignable === true;
}

/** The folded keys a filter by `name` matches: itself and its children. */
export function categoryScope(view, name) {
  const node = nodeOf(view, name);
  return new Set([keyOfName(name), ...(node?.children ?? []).map(({ key }) => key)]);
}

/** The stored name of the category's parent, or `''` at the top level or when unlisted. */
export function categoryParentName(view, name) {
  const node = nodeOf(view, name);
  return node?.parentKey ? (view.byKey.get(node.parentKey)?.name ?? '') : '';
}

/**
 * Where an unlisted `name` reads among `roots`, whose positions `index` holds: alphabetically with
 * the unplaced ones, so a tree nobody has arranged stays A to Z whether or not it lists the name.
 */
export function unlistedPosition(roots, index, name) {
  const next = roots.find((node) => !node.placed && name.localeCompare(node.name) < 0);
  return next ? index.get(next.key) - 0.5 : index.size;
}

const ranks = new WeakMap();

function rankIndex(view) {
  if (!ranks.has(view)) {
    const listed = flatNodes(view).filter((node) => !node.locked);
    ranks.set(view, new Map(listed.map((node, at) => [node.key, at])));
  }
  return ranks.get(view);
}

/** A category's depth-first position, an unlisted one by `unlistedPosition`, `general` last. */
export function categoryRank(view, name) {
  const index = view?.byKey ? rankIndex(view) : new Map();
  const key = keyOfName(name);
  if (key === GENERAL) return index.size + 1;
  const roots = (view?.roots ?? []).filter((node) => !node.locked);
  return index.get(key) ?? unlistedPosition(roots, index, String(name));
}

/** The normalized state a write starts from, with its view. */
function prepare(state) {
  const vocabulary = normalizeCustomCategoryNames(state?.vocabulary);
  const tree = normalizeCategoryTree(state?.tree, vocabulary);
  const icons = isPlainObject(state?.icons) ? state.icons : {};
  return { vocabulary, tree, icons, view: categoryTreeView(vocabulary, tree) };
}

function treeMaps(tree) {
  return {
    parents: new Map(Object.entries(tree.parents)),
    disabled: new Set(tree.disabled),
    order: new Map(Object.entries(tree.order)),
  };
}

function treeOf(maps, vocabulary) {
  const raw = {
    parents: Object.fromEntries(maps.parents),
    disabled: [...maps.disabled],
    order: Object.fromEntries(maps.order),
  };
  return normalizeCategoryTree(raw, vocabulary);
}

function writeLevelOrder(maps, level) {
  for (const [at, key] of level.entries()) maps.order.set(key, at);
}

/** Drop every entry under `key`, and every child entry naming it. */
function clearKey(maps, key) {
  maps.parents.delete(key);
  for (const [child, parent] of maps.parents) if (parent === key) maps.parents.delete(child);
  maps.disabled.delete(key);
  maps.order.delete(key);
}

function rekey(maps, from, to) {
  for (const map of [maps.parents, maps.order]) {
    const value = map.get(from);
    if (map.delete(from)) map.set(to, value);
  }
  for (const [child, parent] of maps.parents) if (parent === from) maps.parents.set(child, to);
  if (maps.disabled.delete(from)) maps.disabled.add(to);
}

const iconsWithout = (icons, ...keys) =>
  Object.fromEntries(Object.entries(icons).filter(([key]) => !keys.includes(normalizeTag(key))));

function iconsWith(icons, key, icon) {
  const value = normalizeCategoryIcon(icon);
  const rest = Object.entries(iconsWithout(icons, key));
  return Object.fromEntries(value ? [...rest, [key, value]] : rest);
}

const iconOf = (icons, key) =>
  Object.entries(icons).find(([one]) => normalizeTag(one) === key)?.[1];

function nameRefusal(view, name, ownKey) {
  const trimmed = trimString(name);
  if (!trimmed) return refuse('category-name-empty');
  const key = normalizeTag(trimmed);
  if (key === GENERAL) return refuse('category-name-reserved', { name: trimmed });
  if (key !== ownKey && view.byKey.has(key))
    return refuse('category-name-taken', { name: trimmed, key });
  return null;
}

function targetRefusal(view, key) {
  const node = view.byKey.get(key);
  if (!node) return refuse('category-unknown', { key });
  return node.locked ? refuse('category-locked', { key }) : null;
}

/** The refusal of filing `key` (or a new category, `null`) under `parentKey`, `''` the top level. */
function parentRefusal(view, key, parentKey) {
  if (!parentKey) return null;
  if (parentKey === GENERAL || parentKey === key)
    return refuse('category-bad-parent', { key, parentKey });
  const parent = view.byKey.get(parentKey);
  if (!parent) return refuse('category-unknown', { key: parentKey });
  const grows =
    parent.parentKey !== '' || (key !== null && view.byKey.get(key).children.length > 0);
  return grows ? refuse('category-third-level', { key, parentKey }) : null;
}

const written = (s, changes) => ({
  ok: true,
  ...changes.extra,
  next: { vocabulary: s.vocabulary, tree: s.tree, icons: s.icons, ...changes.next },
});

/** Add a category at the top level or under a top-level `parentKey`, unplaced on its level. */
export function addCategory(state, { name, parentKey = '', icon = '' } = {}) {
  const s = prepare(state);
  const parent = normalizeTag(parentKey);
  const refusal = nameRefusal(s.view, name, null) ?? parentRefusal(s.view, null, parent);
  if (refusal) return refusal;
  const trimmed = trimString(name);
  const key = normalizeTag(trimmed);
  const maps = treeMaps(s.tree);
  clearKey(maps, key);
  if (parent) maps.parents.set(key, parent);
  const vocabulary = [...s.vocabulary, trimmed];
  const tree = treeOf(maps, vocabulary);
  return written(s, {
    extra: { key },
    next: { vocabulary, tree, icons: iconsWith(s.icons, key, icon) },
  });
}

/** Rename every spelling of `key` to `name`; its entries, its children's and its icon follow. */
export function renameCategory(state, key, name) {
  const s = prepare(state);
  const from = normalizeTag(key);
  const refusal = targetRefusal(s.view, from) ?? nameRefusal(s.view, name, from);
  if (refusal) return refusal;
  const trimmed = trimString(name);
  const to = normalizeTag(trimmed);
  const { spellings } = s.view.byKey.get(from);
  const at = s.vocabulary.findIndex((one) => normalizeTag(one) === from);
  const vocabulary = s.vocabulary.filter((one) => normalizeTag(one) !== from);
  vocabulary.splice(at, 0, trimmed);
  const maps = treeMaps(s.tree);
  let { icons } = s;
  if (to !== from) {
    clearKey(maps, to);
    rekey(maps, from, to);
    icons = iconsWith(iconsWithout(icons, from), to, iconOf(icons, from));
  }
  const tree = treeOf(maps, vocabulary);
  return written(s, {
    extra: { key: to, fromSpellings: spellings },
    next: { vocabulary, tree, icons },
  });
}

/**
 * File `key` under `parentKey` (`''` the top level) at `index` among the level's other unlocked
 * rows, as `TreeTable` reports a move under `pinLocked`, and write `order` for the whole level.
 */
export function placeCategory(state, key, parentKey, index) {
  const s = prepare(state);
  const own = normalizeTag(key);
  const parent = normalizeTag(parentKey);
  const refusal = targetRefusal(s.view, own) ?? parentRefusal(s.view, own, parent);
  if (refusal) return refusal;
  const level = (parent ? s.view.byKey.get(parent).children : s.view.roots)
    .filter((node) => !node.locked && node.key !== own)
    .map((node) => node.key);
  if (!Number.isInteger(index) || index < 0 || index > level.length) {
    return refuse('category-move-range', { key: own, parentKey: parent, index });
  }
  level.splice(index, 0, own);
  const maps = treeMaps(s.tree);
  if (parent) maps.parents.set(own, parent);
  else maps.parents.delete(own);
  writeLevelOrder(maps, level);
  return written(s, { next: { tree: treeOf(maps, s.vocabulary) } });
}

/** Switch a category on or off; no record changes. */
export function setCategoryEnabled(state, key, enabled) {
  const s = prepare(state);
  const own = normalizeTag(key);
  const refusal = targetRefusal(s.view, own);
  if (refusal) return refusal;
  const maps = treeMaps(s.tree);
  if (enabled) maps.disabled.delete(own);
  else maps.disabled.add(own);
  return written(s, { next: { tree: treeOf(maps, s.vocabulary) } });
}

/** Set or, with an empty icon, clear a category's icon, `general`'s included. */
export function setCategoryIcon(state, key, icon) {
  const s = prepare(state);
  const own = normalizeTag(key);
  if (!s.view.byKey.has(own)) return refuse('category-unknown', { key: own });
  return written(s, { next: { icons: iconsWith(s.icons, own, icon) } });
}

/** The state once `node` is gone: its children take its place at the top level, off if it was. */
function afterDelete(s, node) {
  const vocabulary = s.vocabulary.filter((one) => normalizeTag(one) !== node.key);
  const maps = treeMaps(s.tree);
  clearKey(maps, node.key);
  const flattened = node.children.map((child) => child.key);
  if (flattened.length > 0) {
    const roots = s.view.roots.flatMap((one) => {
      if (one.locked) return [];
      return one.key === node.key ? flattened : [one.key];
    });
    writeLevelOrder(maps, roots);
    if (!node.enabled) for (const child of flattened) maps.disabled.add(child);
  }
  const tree = treeOf(maps, vocabulary);
  const next = { vocabulary, tree, icons: iconsWithout(s.icons, node.key) };
  return { next, flattened, view: categoryTreeView(vocabulary, tree) };
}

/** The nodes, in reading order, that a delete of `key` may reassign its records to. */
export function deleteDestinations(state, key) {
  const s = prepare(state);
  const node = s.view.byKey.get(normalizeTag(key));
  if (!node || node.locked) return [];
  return flatNodes(afterDelete(s, node).view).filter((one) => one.assignable);
}

/**
 * Delete `key`, reassigning its records to `destinationName` (`general` when empty), which must
 * be assignable once the delete is done. Answers `fromSpellings`, `reassignTo` (the stored name)
 * and `flattened` (the keys of the children moved to the top level).
 */
export function deleteCategory(state, key, destinationName) {
  const s = prepare(state);
  const own = normalizeTag(key);
  const refusal = targetRefusal(s.view, own);
  if (refusal) return refusal;
  const node = s.view.byKey.get(own);
  const after = afterDelete(s, node);
  const destination = nodeOf(after.view, destinationName);
  if (!destination?.assignable) {
    return refuse('category-destination-not-assignable', {
      key: own,
      destination: trimString(destinationName),
    });
  }
  const extra = {
    fromSpellings: node.spellings,
    reassignTo: destination.name,
    flattened: after.flattened,
  };
  return written(s, { extra, next: after.next });
}
