/**
 * The words for an iterative Counter Rule, one helper for every player surface: a counter rule
 * reads "{counter} ≥ {value}", a session-count rule "{threshold} sessions" and a previous-action
 * rule "right after {actions}", a status rule "{statuses} is active" and a circumstance rule "a session
 * that is {circumstances}". A rule that does not parse, or names an unknown label, reads `null`.
 */
import { counterRuleFault } from '../../../systems/normalize/iterativeCounterRule.js';
import { iterativeNumber } from '../../../systems/normalize/iterativeRecord.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

const K = Object.freeze({
  counter: 'FABRICATE.App.Journal.Iterative.Rule.Counter',
  sessions: 'FABRICATE.App.Journal.Iterative.Rule.Sessions',
  previous: 'FABRICATE.App.Journal.Iterative.Rule.Previous',
  statusIn: 'FABRICATE.App.Journal.Iterative.Rule.StatusIn',
  statusNotIn: 'FABRICATE.App.Journal.Iterative.Rule.StatusNotIn',
  statusNeither: 'FABRICATE.App.Journal.Iterative.Rule.StatusNeither',
  statusNoneOf: 'FABRICATE.App.Journal.Iterative.Rule.StatusNoneOf',
  statusInInline: 'FABRICATE.App.Journal.Iterative.Rule.StatusInInline',
  statusNotInInline: 'FABRICATE.App.Journal.Iterative.Rule.StatusNotInInline',
  statusNeitherInline: 'FABRICATE.App.Journal.Iterative.Rule.StatusNeitherInline',
  statusNoneOfInline: 'FABRICATE.App.Journal.Iterative.Rule.StatusNoneOfInline',
  circumstanceIn: 'FABRICATE.App.Journal.Iterative.Rule.CircumstanceIn',
  circumstanceNotIn: 'FABRICATE.App.Journal.Iterative.Rule.CircumstanceNotIn',
  and: 'FABRICATE.App.Journal.Iterative.List.And',
  or: 'FABRICATE.App.Journal.Iterative.List.Or',
  comma: 'FABRICATE.App.Journal.Iterative.List.Comma',
});

const THRESHOLD_KEYS = Object.freeze({
  '>=': 'FABRICATE.App.Journal.Iterative.Threshold.AtLeast',
  '<=': 'FABRICATE.App.Journal.Iterative.Threshold.AtMost',
  '>': 'FABRICATE.App.Journal.Iterative.Threshold.Above',
  '<': 'FABRICATE.App.Journal.Iterative.Threshold.Below',
  '=': 'FABRICATE.App.Journal.Iterative.Threshold.Exactly',
});

/** The glyph each Counter Rule `op` reads as. */
export const RULE_SYMBOLS = Object.freeze({ '>=': '≥', '<=': '≤', '>': '>', '<': '<', '=': '=' });

/** "{v} or more", "{v} or less", "more than {v}", "less than {v}" or "exactly {v}". */
export function thresholdText(op, value, localize) {
  const key = THRESHOLD_KEYS[op];
  return key ? localize(key, { value: iterativeNumber(value) }) : '';
}

/** `items` joined as "a, b, c", for a reading that lists facts rather than choices. */
export function commaText(items, localize) {
  const words = arrayOrEmpty(items).filter(Boolean);
  return words.slice(1).reduce((first, next) => localize(K.comma, { first, next }), words[0] ?? '');
}

/** `items` joined as "a, b and c" under `all`, or "a, b or c" under `any`. */
export function listText(items, combine, localize) {
  const words = arrayOrEmpty(items).filter(Boolean);
  if (words.length < 2) return words[0] ?? '';
  const head = commaText(words.slice(0, -1), localize);
  return localize(combine === 'any' ? K.or : K.and, { first: head, last: words.at(-1) });
}

const STATUS_KEYS = Object.freeze({
  standalone: {
    in: K.statusIn,
    notIn: K.statusNotIn,
    neither: K.statusNeither,
    noneOf: K.statusNoneOf,
  },
  inline: {
    in: K.statusInInline,
    notIn: K.statusNotInInline,
    neither: K.statusNeitherInline,
    noneOf: K.statusNoneOfInline,
  },
});

/**
 * "{a or b} is active" under `in`; under `notIn`, which holds when none is active, "{a} isn’t
 * active", "Neither {a} nor {b} is active" or "None of {a, b or c} is active". `inline` reads the
 * mid-sentence forms ("{a} active", "neither {a} nor {b} active"). `null` when a status has no label.
 */
function statusRuleText(rule, labels, localize, inline) {
  const statuses = rule.statusIds.map((id) => labels.status?.(id));
  if (statuses.some((label) => !label)) return null;
  const keys = inline ? STATUS_KEYS.inline : STATUS_KEYS.standalone;
  if (rule.op !== 'notIn') {
    return localize(keys.in, { statuses: listText(statuses, 'any', localize) });
  }
  if (statuses.length === 1) return localize(keys.notIn, { statuses: statuses[0] });
  if (statuses.length === 2) {
    return localize(keys.neither, { first: statuses[0], second: statuses[1] });
  }
  return localize(keys.noneOf, { statuses: listText(statuses, 'any', localize) });
}

/** "a session that is {a or b}", or "a session that isn’t {a or b}" under `notIn`; `null` unlabelled. */
function circumstanceRuleText(rule, labels, localize) {
  const circumstances = rule.circumstanceIds.map((id) => labels.circumstance?.(id));
  if (circumstances.some((label) => !label)) return null;
  const key = rule.op === 'notIn' ? K.circumstanceNotIn : K.circumstanceIn;
  return localize(key, { circumstances: listText(circumstances, 'any', localize) });
}

/**
 * A rule's words, `labels.counter(id)`, `labels.action(id)`, `labels.status(id)` and
 * `labels.circumstance(id)` naming what it reads; `null` when the rule does not parse or names one
 * with no label. `inline` words a status rule for the middle of a sentence.
 */
export function ruleText(rule, labels, localize, { inline = false } = {}) {
  if (counterRuleFault(rule)) return null;
  if (rule.source === 'status') return statusRuleText(rule, labels, localize, inline);
  if (rule.source === 'circumstance') return circumstanceRuleText(rule, labels, localize);
  if (rule.source === 'previousAction') {
    const actions = rule.actionIds.map((id) => labels.action(id));
    if (actions.some((label) => !label)) return null;
    return localize(K.previous, { actions: listText(actions, 'any', localize) });
  }
  const value = iterativeNumber(rule.value);
  if (rule.source === 'sessionCount') {
    return localize(K.sessions, { threshold: thresholdText(rule.op, value, localize) });
  }
  const counter = labels.counter(rule.counterId);
  return counter ? localize(K.counter, { counter, op: RULE_SYMBOLS[rule.op], value }) : null;
}

/** The counter a rule reads, or `null` for any rule on another source. */
export const ruleCounterId = (rule) => (rule?.source === 'counter' ? rule.counterId : null);

/** Whether any of `rules` reads a counter in `ids`. */
export const readsAny = (rules, ids) =>
  arrayOrEmpty(rules).some((rule) => ids.has(ruleCounterId(rule)));
