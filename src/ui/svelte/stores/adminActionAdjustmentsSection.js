/**
 * The library changes behind the Sessions screen's Action Adjustments, for
 * `adminIterativeLibrarySection.js` to commit. Each takes the library clone and answers
 * `{ library, value }`, or `null` to refuse: a list held as authored that is not an array, an
 * unknown id, a value outside its enum, or a counter or action the library lacks.
 */
import {
  ADJUSTMENT_OPS,
  ADJUSTMENT_TARGETS,
} from '../../../systems/normalize/iterativeAdjustments.js';
import { RULE_COMBINES } from '../../../systems/normalize/iterativeCounterRule.js';
import { arrayOrEmpty, isPlainObject, trimString } from '../../../utils/scalars.js';
import { deriveIterativeId } from '../../model/iterativeLibraryNames.js';

import { idsOf, listOf } from './adminStoreInternals.js';
import { reorderedEntries, withoutEntry } from './adminWorkpieceStatusesSection.js';

const holds = (list, id) => arrayOrEmpty(list).some((entry) => entry?.id === id);

/** `from` as written, or `null` for a kind outside the three or a category or action it lacks. */
function writableFrom(library, from) {
  if (from?.kind === 'all') return { kind: 'all' };
  if (from?.kind === 'category' && trimString(from.category) !== '') {
    return { kind: 'category', category: trimString(from.category) };
  }
  if (from?.kind === 'action' && holds(library.actions, from.actionId)) {
    return { kind: 'action', actionId: from.actionId };
  }
  return null;
}

const writableWhen = (when) =>
  isPlainObject(when) && RULE_COMBINES.includes(when.combine) && Array.isArray(when.rules)
    ? { combine: when.combine, rules: when.rules }
    : null;

/**
 * Each key's check and its written form: `undefined` refuses the patch. `counterId` is `null` for
 * every counter, never a stand-in id.
 */
const ADJUSTMENT_FIELDS = Object.freeze({
  name: (_library, name) => (typeof name === 'string' ? trimString(name) : undefined),
  op: (_library, op) => (ADJUSTMENT_OPS.includes(op) ? op : undefined),
  target: (_library, target) => (ADJUSTMENT_TARGETS.includes(target) ? target : undefined),
  counterId: (library, id) => (id === null || holds(library.counters, id) ? id : undefined),
  from: (library, from) => writableFrom(library, from) ?? undefined,
  amount: (_library, amount) => (typeof amount === 'string' ? amount : undefined),
  when: (_library, when) => writableWhen(when) ?? undefined,
});

/** `entry` with the keys `patch` names applied, or `null` when any of them may not be written. */
function patchedAdjustment(library, entry, patch) {
  const next = { ...entry };
  for (const [key, check] of Object.entries(ADJUSTMENT_FIELDS)) {
    if (!(key in patch)) continue;
    const value = check(library, patch[key]);
    if (value === undefined) return null;
    next[key] = value;
  }
  return next;
}

/** The library with entry `id` of list `key` replaced by `patch(list, entry)`, or `null`. */
function patchedEntryOf(library, key, id, patch) {
  const list = listOf(library, key);
  const index = list?.findIndex((entry) => entry?.id === id) ?? -1;
  const next = index < 0 ? null : patch(list, list[index]);
  if (!next) return null;
  return {
    library: { ...library, [key]: list.map((entry, at) => (at === index ? next : entry)) },
    value: true,
  };
}

/**
 * The library with an unnamed Action Adjustment adding 0 to every cost, so it changes nothing until
 * edited; its `value` is its id. Given `statusId`, it is written owned by that Status in the same
 * write, so a refused second write can never leave one no Status owns.
 */
export function addedAdjustment(library, statusId = null) {
  const list = listOf(library, 'actionAdjustments');
  if (!list) return null;
  if (statusId !== null && !holds(library.statuses, statusId)) return null;
  const rules = statusId === null ? [] : [{ source: 'status', op: 'in', statusIds: [statusId] }];
  const entry = {
    id: deriveIterativeId('', 'actionAdjustment', idsOf(list)),
    name: '',
    op: 'add',
    target: 'cost',
    counterId: null,
    from: { kind: 'all' },
    amount: '0',
    when: { combine: 'all', rules },
  };
  return { library: { ...library, actionAdjustments: [...list, entry] }, value: entry.id };
}

/** Writes `patch` (`name`, `op`, `target`, `counterId`, `from`, `amount`, `when`) onto Action Adjustment `id`. */
export const updatedAdjustment = (library, id, patch) =>
  patchedEntryOf(library, 'actionAdjustments', id, (_list, entry) =>
    patchedAdjustment(library, entry, patch)
  );

/** The Action Adjustments writers over the section's `commit`. */
export function actionAdjustmentWriters(commit) {
  return {
    /** Adds an unnamed Action Adjustment that changes nothing, owned by `statusId`; answers its id. */
    addActionAdjustment: (statusId = null) =>
      commit((library) => addedAdjustment(library, statusId)),
    updateActionAdjustment: (id, patch) =>
      commit((library) => updatedAdjustment(library, id, patch ?? {})),
    reorderActionAdjustments: (from, to) =>
      commit((library) => reorderedEntries(library, 'actionAdjustments', from, to)),
    /** Removes the Action Adjustment; nothing else names it, so nothing asks first. */
    deleteActionAdjustment: (id) =>
      commit((library) => withoutEntry(library, 'actionAdjustments', id)),
  };
}
