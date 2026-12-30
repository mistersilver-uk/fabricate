/**
 * `TreeTable`'s move rules: where a row may land, by a key or by a drop, reported as
 * `{ id, parentId, index, position, total }` or `null` for a move the table refuses. Plain data in,
 * plain data out; the table applies nothing.
 */

import { fill } from '../../../utils/fillPlaceholders.js';

import { reorderSentence } from './listReorderSentence.js';
import { formatOrWith } from './localizeOrWith.js';

const isLocked = (node) => node.row.locked === true;

/** The nodes of one level in drawn order: the top level for `''`, else the parent's children. */
export const siblingsOf = (nodes, parentId) => nodes.filter((node) => node.parentId === parentId);

/** Whether a row may move at all: an unlocked row of a reorderable table. */
export const isMovable = (node, reorderable) =>
  Boolean(reorderable) && Boolean(node) && !isLocked(node);

/**
 * The move of row `id` to `slot` among `parentId`'s other children, `''` the top level. Refused
 * for a locked or unknown row, a parent that is not a top-level row, is a `leaf` row or is the
 * row, a row with children leaving the top level, another level without `reparent`, a slot
 * before a locked sibling under `pinLocked`, and a slot where the row already is. `index` counts the level's
 * other rows before the slot, only its unlocked ones under `pinLocked`; `position` of `total`
 * counts every row of the level, the moved one included.
 */
export function planMove(nodes, id, parentId, slot, { reparent = false, pinLocked = false } = {}) {
  const mover = nodes.find((node) => node.id === id);
  if (!mover || isLocked(mover)) return null;
  if (parentId && (parentId === id || mover.childIds.length > 0)) return null;
  const parent = parentId ? nodes.find((node) => node.id === parentId) : null;
  if (parentId && (parent?.level !== 1 || parent.row.leaf === true)) return null;
  if (parentId !== mover.parentId && !reparent) return null;
  const level = siblingsOf(nodes, parentId);
  const others = level.filter((node) => node.id !== id);
  if (!Number.isInteger(slot) || slot < 0 || slot > others.length) return null;
  if (pinLocked && others.slice(slot).some(isLocked)) return null;
  if (parentId === mover.parentId && slot === level.indexOf(mover)) return null;
  const index = pinLocked ? others.slice(0, slot).filter((node) => !isLocked(node)).length : slot;
  return { id, parentId, index, position: slot + 1, total: others.length + 1 };
}

/** The slot after every row of `parentId`'s level but row `id`. */
const lastSlot = (nodes, id, parentId) =>
  siblingsOf(nodes, parentId).filter((node) => node.id !== id).length;

/** The first top-level slot a row leaving `parentId` may take: after the parent, past any lock. */
function outdentSlot(nodes, id, parentId, pinLocked) {
  const roots = siblingsOf(nodes, '').filter((node) => node.id !== id);
  const after = roots.findIndex((node) => node.id === parentId) + 1;
  const pinned = pinLocked ? roots.findLastIndex(isLocked) + 1 : 0;
  return Math.max(after, pinned);
}

/**
 * The move Alt and an arrow key asks of row `id`: Up and Down step it among its siblings, Left
 * takes a child out to the top level after its parent, and Right files a top-level row last under
 * the top-level row above it. `null` for any other key and for a refused move.
 */
export function keyMove(nodes, id, key, options = {}) {
  const mover = nodes.find((node) => node.id === id);
  if (!mover) return null;
  const level = siblingsOf(nodes, mover.parentId);
  const at = level.indexOf(mover);
  if (key === 'ArrowUp') return planMove(nodes, id, mover.parentId, at - 1, options);
  if (key === 'ArrowDown') return planMove(nodes, id, mover.parentId, at + 1, options);
  if (key === 'ArrowLeft' && mover.parentId) {
    const slot = outdentSlot(nodes, id, mover.parentId, options.pinLocked);
    return planMove(nodes, id, '', slot, options);
  }
  const above = level[at - 1];
  if (key === 'ArrowRight' && !mover.parentId && above) {
    return planMove(nodes, id, above.id, lastSlot(nodes, id, above.id), options);
  }
  return null;
}

const MOVE_KEYS = Object.freeze(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** The move keys row `id` takes now, as `aria-keyshortcuts` names them: each `keyMove` allows. */
export const moveShortcuts = (nodes, id, options = {}) =>
  MOVE_KEYS.filter((key) => keyMove(nodes, id, key, options))
    .map((key) => `Alt+${key}`)
    .join(' ');

/** The move that files row `id` last at the top level, the drop zones' one target. */
export function topEndMove(nodes, id, options = {}) {
  return planMove(nodes, id, '', lastSlot(nodes, id, ''), options);
}

const EDGE = 0.28;

/** The slot before (`after` false) or after `over` among its level's rows other than `id`. */
function besideSlot(nodes, id, over, after) {
  const others = siblingsOf(nodes, over.parentId).filter((node) => node.id !== id);
  return others.findIndex((node) => node.id === over.id) + (after ? 1 : 0);
}

/**
 * The drop beside `over`. After an `open` parent the row lands after its children, so the mark
 * goes on the last of them, the row the landing line is drawn under.
 */
function beside(nodes, id, over, after, options, open = false) {
  const move = planMove(nodes, id, over.parentId, besideSlot(nodes, id, over, after), options);
  const last = after && open ? siblingsOf(nodes, over.id).at(-1) : null;
  return move && { move, mark: after ? 'after' : 'before', at: (last ?? over).id };
}

/**
 * A drop that takes row `id` out to the top level after `over`'s parent, marked after the
 * parent's last child, where it lands.
 */
function outdent(nodes, id, over, options) {
  const slot = outdentSlot(nodes, id, over.parentId, options.pinLocked);
  const move = planMove(nodes, id, '', slot, options);
  return move && { move, mark: 'after', at: siblingsOf(nodes, over.parentId).at(-1).id };
}

/**
 * A drop of row `id` on row `over` at `fraction` of its height: a child's top half lands before
 * it and its bottom half after it, and with `band` (the pointer over the check column and the
 * grip track) and `reparent` it takes the row out after the child's parent; a top-level row's top
 * edge lands before it, its bottom edge after it unless it is `open`, and its middle files the
 * row last under it where that move is allowed, else lands beside it by the half.
 * `{ move, mark, at }`, `mark` `before`, `after` or `into`, or `null`.
 */
export function dropOn(nodes, id, over, fraction, open, options = {}, band = false) {
  if (!over || over.id === id) return null;
  const lower = fraction >= 0.5;
  if (over.level === 2 && band && options.reparent) return outdent(nodes, id, over, options);
  if (over.level === 2) return beside(nodes, id, over, lower, options);
  if (fraction < EDGE) return beside(nodes, id, over, false, options);
  if (fraction > 1 - EDGE && !open) return beside(nodes, id, over, true, options);
  const into = planMove(nodes, id, over.id, lastSlot(nodes, id, over.id), options);
  if (into) return { move: into, mark: 'into', at: over.id };
  return beside(nodes, id, over, lower, options, open);
}

const MOVED_INTO_KEY = 'FABRICATE.Common.TreeTable.MovedInto';
const MOVED_INTO_FALLBACK = 'Moved {name} into {parent}, position {position} of {total}.';
const MOVED_TOP_KEY = 'FABRICATE.Common.TreeTable.MovedToTop';
const MOVED_TOP_FALLBACK = 'Moved {name} to the top level, position {position} of {total}.';

/**
 * The live sentence for `move`: the list's reorder sentence within a level, and a sentence naming
 * the new parent, or the top level, across levels. A caller's non-empty `template` wins for both,
 * its `{name}`, `{position}`, `{total}` and `{parent}` filled.
 */
export function moveSentence(localize, nodes, move, template = '') {
  const labelOf = (id) => String(nodes.find((node) => node.id === id)?.row.label ?? '').trim();
  const mover = nodes.find((node) => node.id === move.id);
  const name = labelOf(move.id);
  if (mover?.parentId === move.parentId) {
    return reorderSentence(localize, name, move.position, move.total, template);
  }
  const data = {
    name,
    parent: labelOf(move.parentId),
    position: String(move.position),
    total: String(move.total),
  };
  if (typeof template === 'string' && template !== '') return fill(template, data);
  const localizeOr = formatOrWith(localize);
  return move.parentId
    ? localizeOr(MOVED_INTO_KEY, MOVED_INTO_FALLBACK, data)
    : localizeOr(MOVED_TOP_KEY, MOVED_TOP_FALLBACK, data);
}
