/**
 * The system's Workpiece Statuses, `CraftingSystem.iterative.statuses` (`data-models` CraftingSystem
 * 37), and the status target of an action effect. The list is emitted only when it holds an entry,
 * and a present non-array is kept as authored. A status whose `maxStacks` is not a positive integer
 * is kept with only its known keys, because coercing it would change what `@status` reads.
 */
import { cloneJson, isPlainObject, trimString } from '../../utils/scalars.js';
import {
  isIterativeId,
  keepKnownKeys,
  normalizeAmount,
  optionalText,
  uniqueIdentified,
} from '../iterative/counterRule.js';

export const STATUS_EFFECT_OPS = Object.freeze(['apply', 'remove']);

const STATUS_KEYS = Object.freeze(['id', 'label', 'description', 'maxStacks']);

const isPositiveInteger = (value) => Number.isInteger(value) && value > 0;

/** `null` for a well-formed status, else `'id'` or `'maxStacks'`; an absent `maxStacks` reads 1. */
export function workpieceStatusFault(raw) {
  if (!isIterativeId(raw?.id)) return 'id';
  return raw.maxStacks === undefined || isPositiveInteger(raw.maxStacks) ? null : 'maxStacks';
}

function normalizeStatus(raw) {
  if (workpieceStatusFault(raw)) return keepKnownKeys(raw, STATUS_KEYS);
  return {
    id: raw.id,
    label: trimString(raw.label),
    ...optionalText('description', raw.description),
    maxStacks: raw.maxStacks ?? 1,
  };
}

/** `{ statuses }` for a list holding a status or a present non-array kept as authored, else `{}`. */
export function statusesEntry(raw) {
  if (raw != null && !Array.isArray(raw)) return { statuses: cloneJson(raw) };
  const statuses = uniqueIdentified(raw).map(normalizeStatus);
  return statuses.length > 0 ? { statuses } : {};
}

/** `null` for a status effect's target, op and amount that parse, else `'target'`, `'op'` or `'amount'`. */
export function statusEffectFault(raw) {
  if (!isPlainObject(raw?.target) || !isIterativeId(raw.target.statusId)) return 'target';
  if (!STATUS_EFFECT_OPS.includes(raw.op)) return 'op';
  return raw.op === 'apply' && normalizeAmount(raw.amount) === null ? 'amount' : null;
}

/** A parsed status effect's `{ target, op, amount }`; the Status Duration is always blank on `remove`. */
export const statusEffectParts = ({ target, op, amount }) => ({
  target: { kind: 'status', statusId: target.statusId },
  op,
  amount: op === 'remove' ? '' : normalizeAmount(amount),
});
