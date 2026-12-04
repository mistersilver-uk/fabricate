/**
 * Counter-rule evaluation: whether a `CounterRule` holds against the facts of an iterative run.
 */
import {
  counterRuleFault,
  comparisonFault,
  listIdsKey,
} from '../normalize/iterativeCounterRule.js';
import { iterativeNumber } from '../normalize/iterativeRecord.js';

/** The comparison each rule `op` applies, `(actual, value) => boolean`. */
export const COMPARISONS = Object.freeze({
  '>=': (actual, value) => actual >= value,
  '<=': (actual, value) => actual <= value,
  '>': (actual, value) => actual > value,
  '<': (actual, value) => actual < value,
  '=': (actual, value) => actual === value,
});

/** Whether `actual` is a number that holds `comparison`'s `op` against its `value`. */
export const comparisonHolds = (comparison, actual) =>
  comparisonFault(comparison) === null &&
  typeof actual === 'number' &&
  COMPARISONS[comparison.op](actual, iterativeNumber(comparison.value));

/**
 * Whether `rule` holds against `facts`, `{ counters: Map<counterId, number>, sessionCount,
 * previousActionId, statuses?: Map<statusId, object>, circumstanceId? }`, absent `statuses` holding
 * none active. A rule that does not parse, a counter with no value, and `previousAction` with no
 * previous action hold nothing; with no circumstance only `notIn` holds.
 */
export function evaluateCounterRule(rule, facts) {
  if (counterRuleFault(rule)) return false;
  if (rule.source === 'previousAction') {
    return facts.previousActionId !== null && rule.actionIds.includes(facts.previousActionId);
  }
  if (listIdsKey(rule.source)) {
    const listed =
      rule.source === 'status'
        ? rule.statusIds.some((id) => facts.statuses?.has(id) === true)
        : rule.circumstanceIds.includes(facts.circumstanceId ?? null);
    return rule.op === 'notIn' ? !listed : listed;
  }
  const actual =
    rule.source === 'counter' ? facts.counters.get(rule.counterId) : facts.sessionCount;
  return comparisonHolds(rule, actual);
}
