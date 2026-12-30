/**
 * What a category tree manager draws from a `categoryTreeView`: the `TreeTable` rows and columns,
 * the head's count, the inspector's facts for one category and the lines its writes speak. Copy
 * arrives through an injected `text(key, data)`, and every key is a complete literal.
 */
import { deleteDestinations } from '../../../../../systems/categoryTree.js';
import { categoryIconFor } from '../../../../../utils/categoryIcons.js';

const GENERAL = 'general';

/** Each vocabulary's own words, by `vocabularyKind`. */
const KIND_KEYS = Object.freeze({
  recipe: {
    title: 'FABRICATE.Admin.Manager.TagsCategories.Categories',
    subline: 'FABRICATE.Admin.Manager.TagsCategories.CategoriesSubline',
    search: 'FABRICATE.Admin.Manager.TagsCategories.SearchCategoriesLabel',
    aside: 'FABRICATE.Admin.Manager.Category.Tree.RecipeAside',
    newLabel: 'FABRICATE.Admin.Manager.Category.Tree.RecipeNew',
    column: 'FABRICATE.Admin.Manager.Category.Tree.RecipeColumn',
    one: 'FABRICATE.Admin.Manager.Category.Tree.RecipeCountOne',
    other: 'FABRICATE.Admin.Manager.Category.Tree.RecipeCount',
    general: 'FABRICATE.Admin.Manager.Recipe.General',
  },
  component: {
    title: 'FABRICATE.Admin.Manager.TagsCategories.ComponentCategories',
    subline: 'FABRICATE.Admin.Manager.TagsCategories.ComponentCategoriesSubline',
    search: 'FABRICATE.Admin.Manager.TagsCategories.SearchComponentCategoriesLabel',
    aside: 'FABRICATE.Admin.Manager.Category.Tree.ComponentAside',
    newLabel: 'FABRICATE.Admin.Manager.Category.Tree.ComponentNew',
    column: 'FABRICATE.Admin.Manager.Category.Tree.ComponentColumn',
    one: 'FABRICATE.Admin.Manager.Category.Tree.ComponentCountOne',
    other: 'FABRICATE.Admin.Manager.Category.Tree.ComponentCount',
    general: 'FABRICATE.Common.General',
  },
});

/** The key each write's refusal code is spoken by. */
const REFUSAL_KEYS = Object.freeze({
  'category-name-empty': 'FABRICATE.Admin.Manager.Category.Tree.Refused.NameEmpty',
  'category-name-reserved': 'FABRICATE.Admin.Manager.Category.Tree.Refused.NameReserved',
  'category-name-taken': 'FABRICATE.Admin.Manager.Category.Tree.Refused.NameTaken',
  'category-unknown': 'FABRICATE.Admin.Manager.Category.Tree.Refused.Unknown',
  'category-locked': 'FABRICATE.Admin.Manager.Category.Tree.Refused.Locked',
  'category-third-level': 'FABRICATE.Admin.Manager.Category.Tree.Refused.ThirdLevel',
  'category-bad-parent': 'FABRICATE.Admin.Manager.Category.Tree.Refused.BadParent',
  'category-move-range': 'FABRICATE.Admin.Manager.Category.Tree.Refused.MoveRange',
  'category-destination-not-assignable':
    'FABRICATE.Admin.Manager.Category.Tree.Refused.Destination',
  'category-records-unsaved': 'FABRICATE.Admin.Manager.Category.Tree.Refused.RecordsUnsaved',
  'category-write-failed': 'FABRICATE.Admin.Manager.Category.Tree.Refused.WriteFailed',
});

/** The line a successful write speaks, by act. */
const DONE_KEYS = Object.freeze({
  add: 'FABRICATE.Admin.Manager.Category.Tree.Said.Added',
  rename: 'FABRICATE.Admin.Manager.Category.Tree.Said.Renamed',
  place: 'FABRICATE.Admin.Manager.Category.Tree.Said.Moved',
  on: 'FABRICATE.Admin.Manager.Category.Tree.Said.On',
  off: 'FABRICATE.Admin.Manager.Category.Tree.Said.Off',
  icon: 'FABRICATE.Admin.Manager.Category.Tree.Said.Icon',
  remove: 'FABRICATE.Admin.Manager.Category.Tree.Said.Deleted',
});

/** The manager's words for one vocabulary, every one already localized. */
export function categoryTreeWords(kind, text) {
  const keys = KIND_KEYS[kind] ?? KIND_KEYS.recipe;
  return {
    title: text(keys.title),
    subline: text(keys.subline),
    search: text(keys.search),
    aside: text(keys.aside),
    newLabel: text(keys.newLabel),
    column: text(keys.column),
    cellLabel: { one: text(keys.one), other: text(keys.other) },
    general: text(keys.general),
  };
}

/** A category's drawn name: General's localized, every other its stored name. */
export const labelOf = (node, words) => (node.key === GENERAL ? words.general : node.name);

const flatNodes = (view) => view.roots.flatMap((node) => [node, ...node.children]);
const parentOf = (view, node) => (node.parentKey ? view.byKey.get(node.parentKey) : null);

/** Why a category cannot be chosen, `''` when it can. */
function offLine(view, node, text) {
  if (!node.enabled) return text('FABRICATE.Admin.Manager.Category.Tree.Off');
  const parent = parentOf(view, node);
  if (parent && !parent.enabled) {
    return text('FABRICATE.Admin.Manager.Category.Tree.OffParent', { parent: parent.name });
  }
  return '';
}

/** The tree as `TreeTable` rows; `count` is the records filed directly under each category. */
export function managerRows(view, { counts, icons, words, text }) {
  return flatNodes(view).map((node) => ({
    id: node.key,
    parentId: node.parentKey,
    label: labelOf(node, words),
    icon: categoryIconFor(icons, node.key),
    locked: node.locked,
    checkLocked: node.locked,
    leaf: node.locked,
    muted: !node.assignable,
    sub: offLine(view, node, text),
    count: counts?.get(node.key) ?? 0,
  }));
}

/** The tree cell and the count column, which drops under a 480px tree only while `stacked`. */
export function managerColumns(words, stacked) {
  return [
    { key: 'label', label: words.title, rowHeader: true },
    {
      key: 'count',
      label: words.column,
      cell: 'figure',
      cellLabel: words.cellLabel,
      ...(stacked && { hideBelow: 480 }),
    },
  ];
}

export const switchedOnKeys = (view) =>
  flatNodes(view)
    .filter((node) => node.enabled)
    .map((node) => node.key);

/** `N categories · M can be chosen`, General counted in both. */
export function countLine(view, text) {
  const nodes = flatNodes(view);
  const data = { total: nodes.length, assignable: nodes.filter((one) => one.assignable).length };
  return text('FABRICATE.Admin.Manager.Category.Tree.Head', data);
}

/** The parent choices: No parent, then every other top-level category but General. */
export function parentChoices(view, key, words, text) {
  const none = { value: '', label: text('FABRICATE.Admin.Manager.Category.Tree.NoParent') };
  if (view.byKey.get(key)?.children.length) return [none];
  const roots = view.roots.filter((node) => !node.locked && node.key !== key);
  return [none, ...roots.map((node) => ({ value: node.key, label: labelOf(node, words) }))];
}

function switchCaption(view, node, text) {
  const parent = parentOf(view, node);
  if (!node.enabled) return text('FABRICATE.Admin.Manager.Category.Tree.SwitchOff');
  if (parent && !parent.enabled) {
    return text('FABRICATE.Admin.Manager.Category.Tree.SwitchParentOff', { parent: parent.name });
  }
  if (node.children.length > 0) return text('FABRICATE.Admin.Manager.Category.Tree.SwitchChildren');
  return text('FABRICATE.Admin.Manager.Category.Tree.SwitchOn');
}

/** What the inspector says about one category, or `null` when the tree holds no such key. */
export function categoryFacts(view, key, { counts, icons, words, text }) {
  const node = view.byKey.get(key);
  if (!node) return null;
  const parent = parentOf(view, node);
  const countOf = (one) => counts?.get(one.key) ?? 0;
  const inside = node.children.reduce((sum, child) => sum + countOf(child), 0);
  return {
    key: node.key,
    name: labelOf(node, words),
    locked: node.locked,
    enabled: node.enabled,
    icon: categoryIconFor(icons, node.key),
    path: parent
      ? text('FABRICATE.Admin.Manager.Category.Tree.ChildOf', { parent: parent.name })
      : text('FABRICATE.Admin.Manager.Category.Tree.TopLevel'),
    parentKey: node.parentKey,
    parentName: parent?.name ?? text('FABRICATE.Admin.Manager.Category.Tree.NoParent'),
    parentHint:
      node.children.length > 0
        ? text('FABRICATE.Admin.Manager.Category.Tree.ParentHeld')
        : text('FABRICATE.Admin.Manager.Category.Tree.ParentDrag'),
    switchCaption: switchCaption(view, node, text),
    used: countOf(node) || text('FABRICATE.Admin.Manager.Category.Tree.Unused'),
    usedInside: inside
      ? text('FABRICATE.Admin.Manager.Category.Tree.InChildren', { count: inside })
      : '',
    newChild:
      node.locked || parent
        ? ''
        : text('FABRICATE.Admin.Manager.Category.Tree.NewChild', { name: node.name }),
    children: node.children.map((child) => child.name),
  };
}

/** Where a new category goes by default: under the selected parent, or beside a selected child. */
export function defaultNewParent(view, selectedKey) {
  const node = view.byKey.get(selectedKey);
  if (!node || node.locked) return '';
  return node.parentKey || node.key;
}

/** The row a selection moves to once `key` is gone: the next of its level, the previous, its parent. */
export function neighbourOf(view, key) {
  const node = view.byKey.get(key);
  if (!node) return '';
  const parent = parentOf(view, node);
  const level = (parent?.children ?? view.roots).map((one) => one.key);
  const at = level.indexOf(key);
  return level[at + 1] ?? level[at - 1] ?? parent?.key ?? '';
}

/** The other unlocked keys of `parentKey`'s level, `''` the top level, as a move counts them. */
export function levelOthers(view, key, parentKey) {
  const level = parentKey ? (view.byKey.get(parentKey)?.children ?? []) : view.roots;
  return level.filter((node) => !node.locked && node.key !== key).map((node) => node.key);
}

/** The delete row's sentence: what moves, which children go to the top level, what keeps the world. */
export function deleteConsequence(facts, impact, text) {
  const lines = [];
  if (impact.moving)
    lines.push(text('FABRICATE.Admin.Manager.Category.Tree.DeleteMoves', { count: impact.moving }));
  if (facts.children.length > 0)
    lines.push(
      text('FABRICATE.Admin.Manager.Category.Tree.DeleteChildren', {
        names: facts.children.join(', '),
      })
    );
  if (impact.keepWorld)
    lines.push(
      text('FABRICATE.Admin.Manager.Category.Tree.DeleteKeepWorld', { count: impact.keepWorld })
    );
  if (lines.length === 0) lines.push(text('FABRICATE.Admin.Manager.Category.Tree.DeleteUnused'));
  return lines.join(' ');
}

/** The write state a view was read from, which the delete's destination rules take. */
function stateOfView(view) {
  const nodes = flatNodes(view).filter((node) => !node.locked);
  const levels = [view.roots, ...view.roots.map((root) => root.children)];
  const placed = levels.flatMap((level) => level.filter((node) => node.placed));
  return {
    vocabulary: nodes.flatMap((node) => node.spellings),
    tree: {
      parents: Object.fromEntries(
        nodes.filter((n) => n.parentKey).map((n) => [n.key, n.parentKey])
      ),
      disabled: nodes.filter((node) => !node.enabled).map((node) => node.key),
      order: Object.fromEntries(placed.map((node, at) => [node.key, at])),
    },
  };
}

/** Where a delete of `key` may send its records, General first, as `Select` options. */
export function destinationChoices(view, key, words) {
  return deleteDestinations(stateOfView(view), key).map((node) => ({
    value: node.name,
    label: labelOf(node, words),
    level: node.parentKey ? 1 : 0,
  }));
}

/** The line one write speaks, naming the vocabulary: its done line, else its refusal. */
export function resultLine(result, act, name, { words, text }) {
  const line = result?.ok ? text(DONE_KEYS[act], { name }) : refusalText(result?.code, name, text);
  return text('FABRICATE.Admin.Manager.Category.Tree.Said.Line', { vocabulary: words.title, line });
}

/** A refusal code's sentence, any unknown code read as a failed write. */
export const refusalText = (code, name, text) =>
  text(REFUSAL_KEYS[code] ?? REFUSAL_KEYS['category-write-failed'], { name: String(name).trim() });

/** The refusal under a name field as it is typed: none for an empty name still to come. */
export function nameRefusal(code, name, text) {
  if (!code || (code === 'category-name-empty' && !String(name ?? '').trim())) return '';
  return refusalText(code, name, text);
}
