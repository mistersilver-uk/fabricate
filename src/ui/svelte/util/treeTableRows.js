/**
 * `TreeTable`'s row model: a caller's flat rows as a tree two or three levels deep in drawn order, the rows a
 * collapse leaves showing, and what each navigation key does. Plain data in, plain data out.
 */

import { isPlainObject } from '../../../utils/scalars.js';

/** An id as the tree keys it: a string or number, trimmed, as text; `''` for anything else. */
export const idText = (value) =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

/** The ids `list` names, as text, without blanks; empty when `list` is not an array. */
export function idSetOf(list) {
  return new Set((Array.isArray(list) ? list : []).map(idText).filter(Boolean));
}

/**
 * The tree in drawn order: each level-1 row in the order given, followed by its children in the
 * order given, each followed by its own. A row that is not a plain object, or whose `id` is blank
 * or repeats an earlier one, is dropped. A row draws at level n + 1 when its parents reach a row
 * with no parent of its own in n steps, n under `depth`, 2 unless `depth` is 3; any other row, one
 * in a loop of parents included, draws at level 1. Each node is `{ id, parentId, level, row,
 * childIds, posinset, setsize, last }`, `parentId` `''` at level 1, and `last` true on a parent's
 * last child.
 */
export function treeNodesOf(rows, depth = 2) {
  const deepest = depth === 3 ? 3 : 2;
  const kept = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = isPlainObject(row) ? idText(row.id) : '';
    if (id && !kept.has(id)) kept.set(id, row);
  }
  const ownParent = (id) => {
    const parentId = idText(kept.get(id).parentId);
    return parentId && kept.has(parentId) ? parentId : '';
  };
  // A row's level is one more than the steps its parents take to reach a row with no parent.
  const levelOf = (id) => {
    let at = id;
    for (let level = 1; level <= deepest; level += 1) {
      at = ownParent(at);
      if (!at) return level;
    }
    return 1;
  };
  const childrenOf = new Map();
  const roots = [];
  for (const id of kept.keys()) {
    const parentId = levelOf(id) > 1 ? idText(kept.get(id).parentId) : '';
    if (!parentId) roots.push(id);
    else if (childrenOf.has(parentId)) childrenOf.get(parentId).push(id);
    else childrenOf.set(parentId, [id]);
  }
  const walk = (id, parentId, index, siblings) => {
    const children = childrenOf.get(id) ?? [];
    return [
      {
        id,
        parentId,
        level: levelOf(id),
        row: kept.get(id),
        childIds: children,
        posinset: index + 1,
        setsize: siblings.length,
        last: Boolean(parentId) && index === siblings.length - 1,
      },
      ...children.flatMap((childId, at) => walk(childId, id, at, children)),
    ];
  };
  return roots.flatMap((id, index) => walk(id, '', index, roots));
}

/**
 * The ids of the open parents when the caller leaves the open state to the table: every parent
 * but the ones in `closedIds`, so a parent the rows newly carry draws open.
 */
export function openIdsOf(nodes, closedIds) {
  return new Set(
    nodes
      .filter((node) => node.childIds.length > 0 && !closedIds.has(node.id))
      .map((node) => node.id)
  );
}

/** A new set of `ids` with `id` in it when `present`, else without it; `ids` is left as it was. */
export function toggledIds(ids, id, present) {
  const next = new Set(ids);
  if (present) next.add(id);
  else next.delete(id);
  return next;
}

/** The nodes drawn while `openIds` are open: a child shows only while its parent shows and is open. */
export function shownNodesOf(nodes, openIds) {
  const shown = new Set();
  return nodes.filter((node) => {
    const drawn = !node.parentId || (openIds.has(node.parentId) && shown.has(node.parentId));
    if (drawn) shown.add(node.id);
    return drawn;
  });
}

/** Whether a node opens and closes: a row with at least one child. */
export const isParent = (node) => Boolean(node) && node.childIds.length > 0;

const STEPS = Object.freeze({ ArrowDown: 1, ArrowUp: -1 });

function sideways(shown, index, key, openIds) {
  const node = shown[index];
  const open = isParent(node) && openIds.has(node.id);
  if (key === 'ArrowRight') {
    if (isParent(node) && !open) return { toggle: node.id, expanded: true };
    return open ? { focus: shown[index + 1].id } : null;
  }
  if (open) return { toggle: node.id, expanded: false };
  return node.parentId ? { focus: node.parentId } : null;
}

/**
 * What `key` does on the shown row at `index`: `{ focus: id }` moves the cursor, `{ toggle: id,
 * expanded }` opens or closes a parent, and `null` does nothing. Up and Down move one row and stop
 * at the ends; Home and End reach the first and last row; Right opens a closed parent or moves to
 * an open one's first child; Left closes an open parent or moves to a child's parent.
 */
export function treeKeyMove(shown, index, key, openIds) {
  if (!Number.isInteger(index) || index < 0 || index >= shown.length) return null;
  if (key === 'Home') return { focus: shown[0].id };
  if (key === 'End') return { focus: shown.at(-1).id };
  if (Object.hasOwn(STEPS, key)) {
    const next = shown[index + STEPS[key]];
    return next ? { focus: next.id } : null;
  }
  if (key === 'ArrowRight' || key === 'ArrowLeft') return sideways(shown, index, key, openIds);
  return null;
}

/**
 * A child count's template for `count`: a string template as it is, or `{ one, other }`'s `one`
 * for a count of 1 and `other` for any other; `''` when the template has no such member.
 */
export function countTemplateFor(template, count) {
  if (typeof template === 'string') return template;
  if (!isPlainObject(template)) return '';
  const member = count === 1 ? template.one : template.other;
  return typeof member === 'string' ? member : '';
}

/** The trimmed, lower-cased words of a search, or `''` when `query` is not a non-blank string. */
export const queryText = (query) =>
  typeof query === 'string' ? query.trim().toLocaleLowerCase() : '';

/**
 * The rows whose `label` holds `query`, and every child of a parent whose label does, in drawn
 * order, as one flat level: each at level 1 with no children, its `sub` the parent's label put
 * through `inParent` (a `{parent}` filler) before any note of its own, joined by `·`.
 */
export function filteredNodesOf(nodes, query, inParent) {
  const words = queryText(query);
  const labelOf = (id) => String(nodes.find((node) => node.id === id)?.row.label ?? '');
  const hit = (label) => label.toLocaleLowerCase().includes(words);
  const matches = nodes.filter(
    (node) => hit(String(node.row.label ?? '')) || (node.parentId && hit(labelOf(node.parentId)))
  );
  return matches.map((node, index) => {
    const note = typeof node.row.sub === 'string' ? node.row.sub.trim() : '';
    const sub = [node.parentId ? inParent(labelOf(node.parentId)) : '', note]
      .filter(Boolean)
      .join(' · ');
    return {
      ...node,
      parentId: '',
      level: 1,
      row: { ...node.row, sub },
      childIds: [],
      posinset: index + 1,
      setsize: matches.length,
      last: false,
    };
  });
}
