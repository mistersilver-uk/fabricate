/**
 * The library's Action Adjustments and the Character Prerequisite ids an action or recipe names
 * (`data-models` CraftingSystem 37, Recipe 19).
 * Each list is emitted only when it holds an entry. An adjustment that does not parse is kept with
 * only its known keys, so it blocks; a present non-array id list is kept as authored.
 */
import {
  arrayOrEmpty,
  cloneJson,
  isPlainObject,
  stringOnlyIdList,
  trimString,
} from '../../utils/scalars.js';
import { actionCategoryKey } from '../iterative/actionCategory.js';

import {
  counterRuleFault,
  normalizeCounterRuleList,
  RULE_COMBINES,
} from './iterativeCounterRule.js';
import {
  isIterativeId,
  keepKnownKeys,
  normalizeAmount,
  uniqueIdentified,
} from './iterativeRecord.js';

export const ADJUSTMENT_OPS = Object.freeze(['add', 'subtract', 'multiply']);
export const ADJUSTMENT_TARGETS = Object.freeze(['cost', 'increase', 'reduction']);

/**
 * Whether a While rule of `entry` says Status `id` is active, which is what ties an Action
 * Adjustment to that status. A `notIn` rule ties it to none.
 */
export const adjustmentAppliesWhile = (entry, id) =>
  arrayOrEmpty(entry?.when?.rules).some(
    (rule) =>
      rule?.source === 'status' && rule.op !== 'notIn' && arrayOrEmpty(rule.statusIds).includes(id)
  );

/**
 * Whether a Status owns `entry`: a While rule says one is active, one of `statusIds` when given.
 * An adjustment no Status owns applies to no attempt, raises nothing and counts nowhere, since
 * there is no adjustment that applies to every action.
 */
export const adjustmentStatusOwned = (entry, statusIds = null) =>
  arrayOrEmpty(entry?.when?.rules).some(
    (rule) =>
      rule?.source === 'status' &&
      rule.op !== 'notIn' &&
      arrayOrEmpty(rule.statusIds).some((id) => statusIds === null || statusIds.has(id))
  );

/** The library's Action Adjustments a Status it holds owns, in library order. */
export function ownedActionAdjustments(library) {
  const statusIds = new Set(arrayOrEmpty(library?.statuses).map((status) => status?.id));
  return arrayOrEmpty(library?.actionAdjustments).filter((entry) =>
    adjustmentStatusOwned(entry, statusIds)
  );
}

const ADJUSTMENT_KEYS = Object.freeze([
  'id',
  'name',
  'op',
  'target',
  'counterId',
  'from',
  'amount',
  'when',
]);
const FROM_KEYS = Object.freeze(['kind', 'category', 'actionId']);
const ADJUSTMENT_WHEN_KEYS = Object.freeze(['combine', 'rules']);

const isCategory = (value) => typeof value === 'string' && value.trim() !== '';

function fromFault(from) {
  if (from == null || (isPlainObject(from) && from.kind === 'all')) return null;
  if (from?.kind === 'category') return isCategory(from.category) ? null : 'from';
  return from?.kind === 'action' && isIterativeId(from.actionId) ? null : 'from';
}

function adjustmentWhenFault(when) {
  if (when == null) return null;
  if (!isPlainObject(when) || !(when.combine == null || RULE_COMBINES.includes(when.combine))) {
    return 'when';
  }
  return when.rules == null || Array.isArray(when.rules) ? null : 'when';
}

/** `null` for a well-formed Action Adjustment, else a short fault code. */
export function actionAdjustmentFault(raw) {
  if (!isIterativeId(raw?.id)) return 'id';
  if (!ADJUSTMENT_OPS.includes(raw.op)) return 'op';
  if (!ADJUSTMENT_TARGETS.includes(raw.target)) return 'target';
  if (!(raw.counterId == null || isIterativeId(raw.counterId))) return 'counterId';
  if (normalizeAmount(raw.amount) === null) return 'amount';
  return fromFault(raw.from) ?? adjustmentWhenFault(raw.when);
}

/** `actionAdjustmentFault(entry)`, else `'rules'` when a While rule does not parse, else `null`. */
export function actionAdjustmentEntryFault(entry) {
  const fault = actionAdjustmentFault(entry);
  if (fault !== null) return fault;
  const rules = arrayOrEmpty(entry?.when?.rules);
  return rules.some((rule) => counterRuleFault(rule) !== null) ? 'rules' : null;
}

/**
 * Whether an adjustment's `from` matches `action`: every action, a category it holds (same name
 * ignoring case and surrounding space), or its id.
 */
export function fromMatchesAction(from, action) {
  if (from?.kind === 'category') {
    const key = actionCategoryKey(from.category);
    return (
      key !== '' && arrayOrEmpty(action?.categories).some((name) => actionCategoryKey(name) === key)
    );
  }
  if (from?.kind === 'action') return action?.id === from.actionId;
  return true;
}

function normalizeFrom(from) {
  if (from?.kind === 'category') return { kind: 'category', category: from.category.trim() };
  if (from?.kind === 'action') return { kind: 'action', actionId: from.actionId };
  return { kind: 'all' };
}

/** An adjustment kept as authored: its known keys, with a `from` and `when` object trimmed alike. */
function keptAdjustment(raw) {
  const kept = keepKnownKeys(raw, ADJUSTMENT_KEYS);
  if (isPlainObject(raw.from)) kept.from = keepKnownKeys(raw.from, FROM_KEYS);
  if (isPlainObject(raw.when)) {
    kept.when = keepKnownKeys(raw.when, ADJUSTMENT_WHEN_KEYS);
    if (Array.isArray(raw.when.rules)) kept.when.rules = normalizeCounterRuleList(raw.when.rules);
  }
  return kept;
}

function normalizeAdjustment(raw) {
  if (actionAdjustmentFault(raw)) return keptAdjustment(raw);
  return {
    id: raw.id,
    name: trimString(raw.name),
    op: raw.op,
    target: raw.target,
    counterId: raw.counterId ?? null,
    from: normalizeFrom(raw.from),
    amount: normalizeAmount(raw.amount),
    when: { combine: raw.when?.combine ?? 'all', rules: normalizeCounterRuleList(raw.when?.rules) },
  };
}

/** `{ [key]: list }` for a list holding an entry, else `{}`. */
const nonEmptyEntry = (key, list) => (list.length > 0 ? { [key]: list } : {});

export const actionAdjustmentsEntry = (raw) =>
  nonEmptyEntry('actionAdjustments', uniqueIdentified(raw).map(normalizeAdjustment));

/** `{ prerequisiteIds }` trimmed and de-duplicated, kept as authored when present and not a list. */
export function prerequisiteIdsEntry(raw) {
  if (raw != null && !Array.isArray(raw)) return { prerequisiteIds: cloneJson(raw) };
  return nonEmptyEntry('prerequisiteIds', stringOnlyIdList(raw));
}
