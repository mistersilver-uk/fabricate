/**
 * Category pickers, filters and group order over a `categoryTreeView`. A `null` view reads as a
 * flat list, and an option's `value` is always a stored name: the record's own spelling for its
 * present category, else the vocabulary's first.
 */
import { unlistedPosition } from '../../systems/categoryTree.js';
// Either shim binds the one shared implementation; the helper serves both vocabularies.
import {
  GENERAL_RECIPE_CATEGORY as GENERAL,
  normalizeRecipeCategory as normalizeCategoryName,
} from '../../utils/recipeCategories.js';
import { normalizeTag } from '../../utils/scalars.js';

/** The separator of a standing-alone path, `Parent › Child`. */
export const CATEGORY_PATH_SEPARATOR = ' › ';

const keyOfName = (name) => normalizeTag(normalizeCategoryName(name));
const identity = (name) => name;
const pathOf = (parentLabel, label) => `${parentLabel}${CATEGORY_PATH_SEPARATOR}${label}`;

/** The stored names of a flat list, `general` first and each key once. */
function flatNames(categories) {
  const seen = new Set([GENERAL]);
  const names = [GENERAL];
  for (const name of Array.isArray(categories) ? categories : []) {
    const key = keyOfName(name);
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(normalizeCategoryName(name));
  }
  return names;
}

function optionOf(name, { level = 0, parentName = '', hint = '' }, { labelFor, iconFor }) {
  const label = labelFor(name);
  const icon = iconFor?.(name);
  return {
    value: name,
    label,
    level,
    ...(parentName && { valueLabel: pathOf(labelFor(parentName), label) }),
    ...(icon && { icon }),
    ...(hint && { hint }),
  };
}

/** The tree's offered rows: every assignable node, and the present one wherever it stands. */
function treePickerRows(view, presentKey, text) {
  const rows = [];
  const shown = (node) => node.assignable || node.key === presentKey;
  const hintOf = (node, parent) => {
    if (node.assignable) return '';
    if (!node.enabled || !parent) return text.off ?? '';
    return (text.offParent ?? '').replace('{parent}', () => parent.name);
  };
  for (const root of view.roots) {
    const rootShown = shown(root);
    if (rootShown) rows.push([root.name, { hint: hintOf(root, null) }]);
    for (const child of root.children) {
      if (!shown(child)) continue;
      const level = rootShown ? 1 : 0;
      rows.push([child.name, { level, parentName: root.name, hint: hintOf(child, root) }]);
    }
  }
  return rows;
}

/**
 * A category picker's options: `general` and every assignable category in tree order, with
 * `level` and a child's `valueLabel`. A present value not assignable stays in its tree place
 * with `text.off`, or `text.offParent` naming its `{parent}` when only that is off, or last with
 * `text.notInList` when unlisted. A `null` view lists `categories`.
 */
export function categoryPickerOptions(view, present, options = {}) {
  const { labelFor = identity, iconFor, text = {}, categories = [] } = options;
  const draw = { labelFor, iconFor };
  const presentKey = present ? keyOfName(present) : '';
  const rows = view
    ? treePickerRows(view, presentKey, text)
    : flatNames(categories).map((name) => [name, {}]);
  const listed = view
    ? view.byKey.has(presentKey)
    : rows.some(([name]) => keyOfName(name) === presentKey);
  if (present && !listed) rows.push([present, { hint: text.notInList ?? '' }]);
  return rows.map(([name, place]) => {
    const option = optionOf(name, place, draw);
    return present && keyOfName(name) === presentKey ? { ...option, value: present } : option;
  });
}

/** Counts by folded key, the first spelling naming each. */
function foldCounts(counts) {
  const folded = new Map();
  for (const [name, count] of counts instanceof Map ? counts : []) {
    const key = keyOfName(name);
    const entry = folded.get(key) ?? { name: normalizeCategoryName(name), count: 0 };
    folded.set(key, { ...entry, count: entry.count + (Number(count) || 0) });
  }
  return folded;
}

/**
 * A category filter's options: every category with its `count`, a parent's including its
 * children's, then any counted category the view does not list; `generalLast` pins `general`.
 */
export function categoryFilterOptions(
  view,
  counts,
  { labelFor = identity, generalLast = false } = {}
) {
  const totals = foldCounts(counts);
  const countOf = (key) => totals.get(key)?.count ?? 0;
  const draw = { labelFor };
  const options = [];
  const unlisted = [...totals]
    .filter(([key]) => !(view?.byKey.has(key) ?? key === GENERAL))
    .map(([, entry]) => entry)
    .toSorted((a, b) => a.name.localeCompare(b.name));
  const pushUnlisted = (reads = () => true) => {
    while (unlisted.length > 0 && reads(unlisted[0].name)) {
      const { name, count } = unlisted.shift();
      options.push({ ...optionOf(name, {}, draw), count });
    }
  };
  const pushRoot = (root) => {
    const total = root.children.reduce((sum, child) => sum + countOf(child.key), countOf(root.key));
    options.push({ ...optionOf(root.name, {}, draw), count: total });
    for (const child of root.children) {
      const place = { level: 1, parentName: root.name };
      options.push({ ...optionOf(child.name, place, draw), count: countOf(child.key) });
    }
  };
  const general = view?.roots[0] ?? { key: GENERAL, name: GENERAL, children: [] };
  for (const root of groupOrder(view ?? { roots: [general] }, generalLast)) {
    if (!root.placed) pushUnlisted((name) => name.localeCompare(root.name) < 0);
    pushRoot(root);
  }
  pushUnlisted();
  if (generalLast) pushRoot(general);
  return options;
}

const byName = (a, b) => a.name.localeCompare(b.name) || (a.key < b.key ? -1 : 1);

/** The top-level nodes in group order; without `generalLast`, `general` sorts among the unplaced roots. */
function groupOrder(view, generalLast) {
  const [general, ...roots] = view.roots;
  const placed = roots.filter((node) => node.placed);
  const unplaced = roots.filter((node) => !node.placed);
  return generalLast ? roots : [...placed, ...[general, ...unplaced].toSorted(byName)];
}

/**
 * A comparator of two stored category names in tree order, an unlisted name alphabetically among
 * the unplaced ones; `generalLast` pins `general` last, else it too keeps its alphabetical place.
 */
export function categoryGroupComparator(view, { generalLast = false } = {}) {
  const roots = view ? groupOrder(view, generalLast) : [];
  const keys = roots.flatMap((node) => [node.key, ...node.children.map(({ key }) => key)]);
  const index = new Map(keys.map((key, at) => [key, at]));
  const positionOf = (name) => {
    const key = keyOfName(name);
    if (generalLast && key === GENERAL) return index.size + 1;
    return index.get(key) ?? unlistedPosition(roots, index, String(name));
  };
  const ranks = new Map();
  const rankOf = (name) => {
    if (!ranks.has(name)) ranks.set(name, positionOf(name));
    return ranks.get(name);
  };
  return (left, right) => rankOf(left) - rankOf(right) || String(left).localeCompare(String(right));
}

/** A category's standing-alone label: `Parent › Child` for a child, else its own label. */
export function categoryGroupLabel(view, name, labelFor = identity) {
  const node = view?.byKey.get(keyOfName(name));
  const parent = node?.parentKey ? view.byKey.get(node.parentKey) : null;
  return parent ? pathOf(labelFor(parent.name), labelFor(name)) : labelFor(name);
}
