/**
 * The library changes behind the Sessions screen's Adjustments and Recipe values cards, for
 * `adminIterativeLibrarySection.js` to commit. Each takes the library clone and answers
 * `{ library, value }`, or `null` to refuse: a list held as authored that is not an array, an
 * unknown id, a value outside its enum, a counter or action the library lacks, a recipe value name
 * that is empty or another's, or a default that is not a finite number.
 */
import {
  ADJUSTMENT_OPS,
  ADJUSTMENT_TARGETS,
} from '../../../systems/normalize/iterativeAdjustments.js';
import { RULE_COMBINES } from '../../../systems/normalize/iterativeCounterRule.js';
import { arrayOrEmpty, isPlainObject, trimString } from '../../../utils/scalars.js';
import {
  deriveIterativeId,
  libraryNameFault,
  uniqueLibraryLabel,
} from '../../model/iterativeLibraryNames.js';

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

/** The library with an unnamed Action Adjustment adding 0 to every cost, so it changes nothing until edited; its `value` is its id. */
export function addedAdjustment(library) {
  const list = listOf(library, 'actionAdjustments');
  if (!list) return null;
  const entry = {
    id: deriveIterativeId('', 'actionAdjustment', idsOf(list)),
    name: '',
    op: 'add',
    target: 'cost',
    counterId: null,
    from: { kind: 'all' },
    amount: '0',
    when: { combine: 'all', rules: [] },
  };
  return { library: { ...library, actionAdjustments: [...list, entry] }, value: entry.id };
}

/** Writes `patch` (`name`, `op`, `target`, `counterId`, `from`, `amount`, `when`) onto Action Adjustment `id`. */
export const updatedAdjustment = (library, id, patch) =>
  patchedEntryOf(library, 'actionAdjustments', id, (_list, entry) =>
    patchedAdjustment(library, entry, patch)
  );

/** The library with a Recipe Value named `base` (uniquely) defaulting to 0; its `value` is its id. */
export function addedRecipeValue(library, base) {
  const list = listOf(library, 'recipeValues');
  if (!list) return null;
  const label = uniqueLibraryLabel(list, base);
  const entry = {
    id: deriveIterativeId(label, 'recipeValue', idsOf(list)),
    label,
    defaultValue: 0,
  };
  return { library: { ...library, recipeValues: [...list, entry] }, value: entry.id };
}

function patchedRecipeValue(list, entry, patch) {
  const next = { ...entry };
  if ('label' in patch) {
    if (libraryNameFault(list, entry.id, patch.label)) return null;
    next.label = trimString(patch.label);
  }
  if ('defaultValue' in patch) {
    if (!Number.isFinite(patch.defaultValue)) return null;
    next.defaultValue = patch.defaultValue;
  }
  return next;
}

/** Writes `patch` (`label`, `defaultValue`) onto Recipe Value `id`; its id never changes. */
export const updatedRecipeValue = (library, id, patch) =>
  patchedEntryOf(library, 'recipeValues', id, (list, entry) =>
    patchedRecipeValue(list, entry, patch)
  );

/** The Action Adjustments and Recipe Values writers over the section's `commit`, with `localized(key, fallback)` for a new name. */
export function actionAdjustmentWriters(commit, localized) {
  return {
    /** Adds an unnamed Action Adjustment that changes nothing; answers its id. */
    addActionAdjustment: () => commit(addedAdjustment),
    updateActionAdjustment: (id, patch) =>
      commit((library) => updatedAdjustment(library, id, patch ?? {})),
    reorderActionAdjustments: (from, to) =>
      commit((library) => reorderedEntries(library, 'actionAdjustments', from, to)),
    /** Removes the Action Adjustment; nothing else names it, so nothing asks first. */
    deleteActionAdjustment: (id) =>
      commit((library) => withoutEntry(library, 'actionAdjustments', id)),
    /** Adds a Recipe Value under a placeholder name, defaulting to 0; answers its id. */
    addRecipeValue: () =>
      commit((library) =>
        addedRecipeValue(
          library,
          localized('FABRICATE.Admin.Manager.Iterative.RecipeValues.NewLabel', 'New value')
        )
      ),
    updateRecipeValue: (id, patch) =>
      commit((library) => updatedRecipeValue(library, id, patch ?? {})),
    reorderRecipeValues: (from, to) =>
      commit((library) => reorderedEntries(library, 'recipeValues', from, to)),
    /** Removes the Recipe Value and rewrites no reference to it; the caller has confirmed. */
    deleteRecipeValue: (id) => commit((library) => withoutEntry(library, 'recipeValues', id)),
  };
}
