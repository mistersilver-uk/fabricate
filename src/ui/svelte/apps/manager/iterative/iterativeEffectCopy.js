/**
 * The words an effect and a counter rule say in the Crafting Action editor: the comparison, combine
 * and operation choices, an effect's one-line summary and the sentence under "Applies when". Every
 * key is a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { RULE_SYMBOLS, ruleText } from '../../../../presenters/iterative/iterativeRuleText.js';
import { interpolate } from '../checks/checksCopy.js';

/** The `Select` options over `COUNTER_RULE_OPS`. */
export const counterOpOptions = (text) => [
  { value: '>=', label: text('FABRICATE.Admin.Manager.Iterative.OpAtLeast', 'is at least') },
  { value: '<=', label: text('FABRICATE.Admin.Manager.Iterative.OpAtMost', 'is at most') },
  { value: '>', label: text('FABRICATE.Admin.Manager.Iterative.OpAbove', 'is above') },
  { value: '<', label: text('FABRICATE.Admin.Manager.Iterative.OpBelow', 'is below') },
  { value: '=', label: text('FABRICATE.Admin.Manager.Iterative.OpExactly', 'is exactly') },
];

/** The All/Any `SegmentedControl` options over how conditions combine. */
export const combineOptions = (text) => [
  { value: 'all', label: text('FABRICATE.Admin.Manager.Iterative.CombineAll', 'All must hold') },
  { value: 'any', label: text('FABRICATE.Admin.Manager.Iterative.CombineAny', 'Any one') },
];

/** The `SegmentedControl` options over `EFFECT_OPS`. */
export const effectOpOptions = (text) => [
  { value: 'add', label: text('FABRICATE.Admin.Manager.Iterative.EffectIncrement', 'Increment') },
  {
    value: 'subtract',
    label: text('FABRICATE.Admin.Manager.Iterative.EffectDecrement', 'Decrement'),
  },
  { value: 'set', label: text('FABRICATE.Admin.Manager.Iterative.EffectSet', 'Set') },
];

/** The `SegmentedControl` options over a status effect's operations. */
export const statusOpOptions = (text) => [
  { value: 'apply', label: text('FABRICATE.Admin.Manager.Iterative.EffectApply', 'Apply') },
  { value: 'remove', label: text('FABRICATE.Admin.Manager.Iterative.EffectRemove', 'Remove') },
];

/** The sentence under an effect's conditions, which follows its All or Any choice. */
export const whenFootnote = (combine, text) =>
  combine === 'any'
    ? text(
        'FABRICATE.Admin.Manager.Iterative.WhenFootAny',
        'Any one of these may hold. Leave it empty to apply every session.'
      )
    : text(
        'FABRICATE.Admin.Manager.Iterative.WhenFootAll',
        'All of these must hold. Leave it empty to apply every session.'
      );

/**
 * How many conditions an effect's `when` carries, check facts included whether or not the action
 * rolls, so an imported effect that reads a check under No check is not summarised as "every session".
 */
export function conditionCount(when) {
  const check =
    (arrayOrEmpty(when?.checkOutcomeIds).length > 0 ? 1 : 0) +
    (typeof when?.success === 'boolean' ? 1 : 0) +
    (when?.value == null ? 0 : 1);
  return check + arrayOrEmpty(when?.rules).length;
}

function countedSummary(count, text) {
  if (count === 0) return text('FABRICATE.Admin.Manager.Iterative.WhenEvery', 'every session');
  if (count === 1)
    return text('FABRICATE.Admin.Manager.Iterative.WhenOne', 'when 1 condition holds');
  return interpolate(
    text('FABRICATE.Admin.Manager.Iterative.WhenMany', 'when {count} conditions hold'),
    { count }
  );
}

/** `parts` joined by the localized "and" or "or". */
function joinWords(parts, word, text) {
  const template =
    word === 'or'
      ? text('FABRICATE.Admin.Manager.Iterative.WhenJoinOr', '{first} or {last}')
      : text('FABRICATE.Admin.Manager.Iterative.WhenJoinAnd', '{first} and {last}');
  return parts.reduce((first, last) => interpolate(template, { first, last }));
}

/** The words of each condition an effect's `when` carries, or `null` when a rule has none. */
function conditionWords(when, { outcomeName, ruleLabels }, text) {
  const words = [];
  const tiers = arrayOrEmpty(when.checkOutcomeIds).map((id) => outcomeName(id) || id);
  if (tiers.length > 0) words.push(joinWords(tiers, 'or', text));
  if (when.success === true)
    words.push(text('FABRICATE.Admin.Manager.Iterative.WhenSucceeded', 'Succeeded'));
  if (when.success === false)
    words.push(text('FABRICATE.Admin.Manager.Iterative.WhenFailed', 'Failed'));
  if (when.value != null) {
    const total = text('FABRICATE.Admin.Manager.Iterative.CheckTotal', 'Check total');
    words.push(`${total} ${RULE_SYMBOLS[when.value.op] ?? ''} ${when.value.value ?? ''}`.trim());
  }
  const localize = (key, data) => interpolate(text(key, key), data);
  for (const rule of arrayOrEmpty(when.rules)) {
    const sentence = ruleText(rule, ruleLabels ?? {}, localize);
    if (!sentence) return null;
    words.push(sentence);
  }
  return words;
}

/**
 * "when Failure and Heat ≥ 3" with `names.outcomeName`, joined by "or" under Any; "every session"
 * with no condition. Without the lookup, or a rule that reads no words, the counted form.
 */
function whenSummary(when, names, text) {
  const count = conditionCount(when);
  if (count === 0 || typeof names.outcomeName !== 'function') return countedSummary(count, text);
  const words = conditionWords(when, names, text);
  if (!words) return countedSummary(count, text);
  const joined = joinWords(words, when.combine === 'any' ? 'or' : 'and', text);
  return interpolate(text('FABRICATE.Admin.Manager.Iterative.WhenNamed', 'when {conditions}'), {
    conditions: joined,
  });
}

/** "Apply Roaring for 2 sessions", a status effect's change in words. */
function statusLine(effect, status, text) {
  const amount = String(effect.amount ?? '').trim();
  const lines = {
    remove: text('FABRICATE.Admin.Manager.Iterative.EffectSummaryRemove', 'Remove {status}'),
    until: text(
      'FABRICATE.Admin.Manager.Iterative.EffectSummaryApplyUntil',
      'Apply {status} until removed'
    ),
    one: text(
      'FABRICATE.Admin.Manager.Iterative.EffectSummaryApplyOne',
      'Apply {status} for 1 session'
    ),
    many: text(
      'FABRICATE.Admin.Manager.Iterative.EffectSummaryApplyFor',
      'Apply {status} for {amount} sessions'
    ),
  };
  const key = effect.op === 'remove' ? 'remove' : { '': 'until', 1: 'one' }[amount] || 'many';
  return interpolate(lines[key], { status, amount });
}

/**
 * "Apply Roaring for 2 sessions" or "Remove Roaring", one dry-run `statusChanges` row in the
 * editor's status words, or `''` for a row that only ended on its own.
 */
export function statusChangeLine(row, statusLabel, text) {
  if (row?.change !== 'applied' && row?.change !== 'removed') return '';
  const op = row.change === 'applied' ? 'apply' : 'remove';
  return statusLine({ op, amount: row.remaining ?? '' }, statusLabel, text);
}

/** "Increment Heat by 2", an effect's change in words. */
export function effectLine(effect, { counterLabel, statusLabel }, text) {
  if (effect.target?.kind === 'status') return statusLine(effect, statusLabel ?? '', text);
  const data = { counter: counterLabel, amount: effect.amount ?? '' };
  const lines = {
    subtract: text(
      'FABRICATE.Admin.Manager.Iterative.EffectSummarySubtract',
      'Decrement {counter} by {amount}'
    ),
    set: text('FABRICATE.Admin.Manager.Iterative.EffectSummarySet', 'Set {counter} to {amount}'),
    add: text(
      'FABRICATE.Admin.Manager.Iterative.EffectSummaryAdd',
      'Increment {counter} by {amount}'
    ),
  };
  return interpolate(lines[effect.op] ?? lines.add, data);
}

/** "Increment Heat by 2 · every session", the line under an effect's name. */
export function effectSummary(effect, names, text) {
  return `${effectLine(effect, names, text)} · ${whenSummary(effect.when, names, text)}`;
}
