/**
 * The `CounterRule` persisted shape. A rule that does not parse is kept with only its known keys,
 * and it blocks.
 */
import { arrayOrEmpty, isPlainObject } from '../../utils/scalars.js';

import { isIterativeId, iterativeNumber, keepKnownKeys } from './iterativeRecord.js';

export const COUNTER_RULE_OPS = Object.freeze(['>=', '<=', '>', '<', '=']);
export const RULE_COMBINES = Object.freeze(['all', 'any']);
/** The polarity of a list-membership rule; an absent `op` reads `'in'`. */
export const LIST_RULE_OPS = Object.freeze(['in', 'notIn']);

const RULE_KEYS = Object.freeze([
  'source',
  'counterId',
  'op',
  'value',
  'actionIds',
  'statusIds',
  'circumstanceIds',
]);
const COMPARISON_KEYS = Object.freeze(['op', 'value']);

/** `null` for `{ op, value }` with a known op and a finite value, else `'op'` or `'value'`. */
export function comparisonFault(raw) {
  if (!COUNTER_RULE_OPS.includes(raw?.op)) return 'op';
  return iterativeNumber(raw?.value) === null ? 'value' : null;
}

const buildComparison = (raw) => ({ op: raw.op, value: iterativeNumber(raw.value) });

export function normalizeComparison(raw) {
  return comparisonFault(raw) ? keepKnownKeys(raw, COMPARISON_KEYS) : buildComparison(raw);
}

const isIdList = (ids) => Array.isArray(ids) && ids.length > 0 && ids.every(isIterativeId);

/** Each list-rule source's id-list key; every list rule shares the `in`/`notIn` polarity `op`. */
const LIST_RULE_ID_KEYS = Object.freeze({ status: 'statusIds', circumstance: 'circumstanceIds' });
export const listIdsKey = (source) =>
  Object.hasOwn(LIST_RULE_ID_KEYS, source) ? LIST_RULE_ID_KEYS[source] : null;

/** A list rule's fault: its id-list key for an empty or malformed list, `'op'` for an unknown polarity. */
function listRuleFault(rule, idsKey) {
  if (!isIdList(rule[idsKey])) return idsKey;
  return rule.op == null || LIST_RULE_OPS.includes(rule.op) ? null : 'op';
}

/**
 * `null` for a well-formed `CounterRule`, else its first fault: `'rule'`, `'source'`,
 * `'actionIds'`, `'statusIds'`, `'circumstanceIds'`, `'counterId'`, `'op'` or `'value'`.
 */
export function counterRuleFault(rule) {
  if (!isPlainObject(rule)) return 'rule';
  if (rule.source === 'previousAction') return isIdList(rule.actionIds) ? null : 'actionIds';
  const idsKey = listIdsKey(rule.source);
  if (idsKey) return listRuleFault(rule, idsKey);
  if (rule.source !== 'counter' && rule.source !== 'sessionCount') return 'source';
  if (rule.source === 'counter' && !isIterativeId(rule.counterId)) return 'counterId';
  return comparisonFault(rule);
}

/** A well-formed rule rebuilt with only its source's keys, else kept with only the known keys. */
export function normalizeCounterRule(raw) {
  if (counterRuleFault(raw)) return keepKnownKeys(raw, RULE_KEYS);
  if (raw.source === 'previousAction') {
    return { source: 'previousAction', actionIds: [...new Set(raw.actionIds)] };
  }
  const idsKey = listIdsKey(raw.source);
  if (idsKey)
    return { source: raw.source, op: raw.op ?? 'in', [idsKey]: [...new Set(raw[idsKey])] };
  const comparison = buildComparison(raw);
  return raw.source === 'counter'
    ? { source: 'counter', counterId: raw.counterId, ...comparison }
    : { source: 'sessionCount', ...comparison };
}

export function normalizeCounterRuleList(raw) {
  return arrayOrEmpty(raw).map(normalizeCounterRule);
}
