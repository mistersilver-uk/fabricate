/**
 * The source model behind `CounterRuleList`: a rule's source choices, its list-membership pickers,
 * its readiness context and the rules a source switch writes. Pure over plain values and the
 * shell's `text(key, fallback)` localizer; every lang key is a literal for `lang-keys-no-orphans`.
 */
import { arrayOrEmpty, isPlainObject } from '../../../../../utils/scalars.js';
import { interpolate } from '../checks/checksCopy.js';

/** The glyph each rule source draws in its row head. */
export const RULE_GLYPHS = Object.freeze({
  counter: 'fas fa-gauge-simple-high',
  sessionCount: 'fas fa-hashtag',
  previousAction: 'fas fa-clock-rotate-left',
  status: 'fas fa-hourglass-half',
  circumstance: 'fas fa-cloud-sun',
});

/** `rules` as a list of objects, a rule that is not one read as `{}`. */
export const ruleList = (rules) =>
  arrayOrEmpty(rules).map((rule) => (isPlainObject(rule) ? rule : {}));

/** `{ id, label }` per entry, an unlabelled one named by its id; anything but a list reads as none. */
export const labelled = (list) =>
  arrayOrEmpty(list).map(({ id, label }) => ({ id, label: label || id }));

/** The ids `ruleFault` judges against; a `null` statuses or circumstances list judges none. */
export const ruleContext = ({
  counterSources,
  actions,
  statuses,
  circumstances,
  circumstancesOn,
}) => ({
  counterIds: new Set(counterSources.map((counter) => counter.id)),
  actionIds: new Set(actions.map((action) => action.id)),
  statusIds: statuses ? new Set(statuses.map((status) => status.id)) : undefined,
  circumstanceIds: circumstances ? new Set(circumstances.map((entry) => entry.id)) : undefined,
  circumstancesOn,
});

/** The list-membership sources: each names its id list, its choices and its `SetPicker` copy. */
export function listSources({ actions, statuses, circumstances }, text) {
  return {
    previousAction: {
      ids: 'actionIds',
      choices: actions,
      label: text('FABRICATE.Admin.Manager.Iterative.RuleActionsLabel', 'Previous action is'),
      search: text('FABRICATE.Admin.Manager.Iterative.RuleActionsSearch', 'Search actions'),
      empty: text('FABRICATE.Admin.Manager.Iterative.RuleActionsEmpty', 'No actions yet.'),
      add: text('FABRICATE.Admin.Manager.Iterative.RuleActionsAdd', 'Choose actions'),
      hook: 'data-counter-rule-actions',
    },
    status: {
      ids: 'statusIds',
      choices: statuses ?? [],
      polarity: [
        {
          value: 'in',
          label: text('FABRICATE.Admin.Manager.Iterative.RulePolarityIn', 'includes'),
        },
        {
          value: 'notIn',
          label: text('FABRICATE.Admin.Manager.Iterative.RulePolarityNotIn', 'doesn’t include'),
        },
      ],
      label: text('FABRICATE.Admin.Manager.Iterative.RuleStatusesLabel', 'Active status is'),
      search: text('FABRICATE.Admin.Manager.Iterative.RuleStatusesSearch', 'Search statuses'),
      empty: text('FABRICATE.Admin.Manager.Iterative.RuleStatusesEmpty', 'No statuses yet.'),
      add: text('FABRICATE.Admin.Manager.Iterative.RuleStatusesAdd', 'Choose statuses'),
      hook: 'data-counter-rule-statuses',
    },
    circumstance: {
      ids: 'circumstanceIds',
      choices: circumstances ?? [],
      polarity: [
        { value: 'in', label: text('FABRICATE.Admin.Manager.Iterative.RuleCircumstanceIn', 'is') },
        {
          value: 'notIn',
          label: text('FABRICATE.Admin.Manager.Iterative.RuleCircumstanceNotIn', 'is not'),
        },
      ],
      label: text('FABRICATE.Admin.Manager.Iterative.RuleCircumstancesLabel', 'Circumstance is'),
      search: text(
        'FABRICATE.Admin.Manager.Iterative.RuleCircumstancesSearch',
        'Search circumstances'
      ),
      empty: text('FABRICATE.Admin.Manager.Iterative.RuleCircumstancesEmpty', 'No circumstances.'),
      add: text('FABRICATE.Admin.Manager.Iterative.RuleCircumstancesAdd', 'Choose circumstances'),
      hook: 'data-counter-rule-circumstances',
    },
  };
}

/** The localized joiner drawn above every rule after the first; `''` while the All/Any control shows. */
export function ruleJoinerWord({ combineControl, joiner }, text) {
  if (combineControl) return '';
  if (joiner === 'and') return text('FABRICATE.Admin.Manager.Iterative.JoinerAnd', 'and');
  if (joiner === 'or') return text('FABRICATE.Admin.Manager.Iterative.JoinerOr', 'or');
  return '';
}

/** A counter's name from the sources, then `counterNames`, else its stored id. */
export const ruleCounterLabel = (id, counterSources, counterNames) =>
  (
    counterSources.find((counter) => counter.id === id) ??
    counterNames.find((counter) => counter.id === id)
  )?.label ?? String(id ?? '');

/** The `Select` value of a rule's source: `counter:<id>` for a counter, else the source itself. */
export const ruleSourceKey = (rule) =>
  rule.source === 'counter' ? `counter:${rule.counterId}` : (rule.source ?? '');

/**
 * The source `Select` options for `rule`: each counter, a counter the sources lack (kept so the
 * rule still reads), Session number, Previous action, then Active status and Circumstance, offered
 * only while their lists allow it or `rule` already reads them.
 */
export function ruleSourceOptions(
  rule,
  {
    counterSources,
    counterNames,
    statuses,
    circumstances,
    circumstancesOn,
    sourceScope,
    context,
    outcome = false,
  },
  text
) {
  const counterWord = text('FABRICATE.Admin.Manager.Iterative.SourceCounterHint', 'counter');
  const options = counterSources.map((counter) => ({
    value: `counter:${counter.id}`,
    label: counter.label,
    hint: counterWord,
  }));
  if (rule.source === 'counter' && !context.counterIds.has(rule.counterId)) {
    const name = ruleCounterLabel(rule.counterId, counterSources, counterNames);
    options.push({
      value: ruleSourceKey(rule),
      label:
        sourceScope === 'step'
          ? interpolate(
              text(
                'FABRICATE.Admin.Manager.Iterative.RuleCounterUntrackedOption',
                '{counter} (not tracked)'
              ),
              { counter: name }
            )
          : name,
      hint: counterWord,
    });
  }
  const offersStatus = (statuses?.length ?? 0) > 0 || rule.source === 'status';
  const offersCircumstance =
    (circumstancesOn && (circumstances?.length ?? 0) > 0) || rule.source === 'circumstance';
  return [
    ...options,
    ...(outcome
      ? []
      : [
          {
            value: 'sessionCount',
            label: text('FABRICATE.Admin.Manager.Iterative.SourceSession', 'Session number'),
          },
          {
            value: 'previousAction',
            label: text(
              'FABRICATE.Admin.Manager.Iterative.SourcePreviousAction',
              'Previous action'
            ),
          },
        ]),
    ...(offersStatus
      ? [
          {
            value: 'status',
            label: text('FABRICATE.Admin.Manager.Iterative.SourceStatus', 'Active status'),
            hint: text('FABRICATE.Admin.Manager.Iterative.SourceStatusHint', 'from Sessions'),
          },
        ]
      : []),
    ...(offersCircumstance
      ? [
          {
            value: 'circumstance',
            label: text('FABRICATE.Admin.Manager.Iterative.SourceCircumstance', 'Circumstance'),
            hint: text(
              'FABRICATE.Admin.Manager.Iterative.SourceCircumstanceHint',
              'this session’s'
            ),
          },
        ]
      : []),
  ];
}

const comparison = (rule) => ({ op: rule.op ?? '>=', value: Number(rule.value ?? 0) });

/** The rule a switch to source `key` writes, keeping what the old rule's lists and comparison hold. */
export function ruleFromSource(rule, key) {
  if (key === 'previousAction') {
    return { source: 'previousAction', actionIds: arrayOrEmpty(rule.actionIds) };
  }
  if (key === 'status') {
    return { source: 'status', op: 'in', statusIds: arrayOrEmpty(rule.statusIds) };
  }
  if (key === 'circumstance') {
    return {
      source: 'circumstance',
      op: 'in',
      circumstanceIds: arrayOrEmpty(rule.circumstanceIds),
    };
  }
  if (key === 'sessionCount') return { source: 'sessionCount', ...comparison(rule) };
  return { source: 'counter', counterId: key.slice('counter:'.length), ...comparison(rule) };
}

/** The rule the adder writes: the first counter at least 0, else Session number at least 1. */
export const freshRule = (counterSources) =>
  counterSources.length > 0
    ? { source: 'counter', counterId: counterSources[0].id, op: '>=', value: 0 }
    : { source: 'sessionCount', op: '>=', value: 1 };

/** The name a rule's remove control uses for its source. */
export function ruleSourceName(rule, { counterSources, counterNames }, text) {
  if (rule.source === 'sessionCount')
    return text('FABRICATE.Admin.Manager.Iterative.SourceSession', 'Session number');
  if (rule.source === 'previousAction')
    return text('FABRICATE.Admin.Manager.Iterative.SourcePreviousAction', 'Previous action');
  if (rule.source === 'status')
    return text('FABRICATE.Admin.Manager.Iterative.SourceStatus', 'Active status');
  if (rule.source === 'circumstance')
    return text('FABRICATE.Admin.Manager.Iterative.SourceCircumstance', 'Circumstance');
  return ruleCounterLabel(rule.counterId, counterSources, counterNames);
}
