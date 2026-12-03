<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of RuleRow, Select, Stepper and SetPicker over C2's CounterRule, shared by the action editor and recipe authoring rather than offered as a vocabulary member -->
<!--
  The list of `CounterRule`s a Crafting Action's availability, an effect's workpiece rules and, in
  C6, a recipe step's rules share: one inline `RuleRow` per rule, and the dashed "Rule" adder. It is
  the one `RuleRow` wrapper for `CounterRule`s, so a caller never builds a rule row itself.

  Props (the contract C6 imports):
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rules` / `combine` | `CounterRule[]` / `'all'` \| `'any'` | `[]` / `'all'` | the rules as drafted, and how they combine |
  | `counterSources` | `{ id, label }[]` | `[]` | the counter sources, a PROP: a caller narrows it, so it is never read from the store |
  | `actions` | `{ id, label }[]` | `[]` | the actions a Previous action rule may name |
  | `statuses` | `{ id, label }[]` | unset | the statuses an Active status rule may name; the source is offered only when it is non-empty, and a rule that already names one keeps its row; unset judges no status rule's ids, `[]` marks every one unknown |
  | `circumstances` | `{ id, label }[]` | unset | the circumstances a Circumstance rule may name, listed on or off; unset judges no circumstance rule |
  | `circumstancesOn` | boolean | `false` | the Circumstance source is offered only while on with `circumstances` non-empty, and a rule that already reads it keeps its row and, while off, its warning |
  | `combineControl` | boolean | `true` | `false` hides the All/Any control, for a caller whose `combine` is set elsewhere |
  | `sourceScope` | `'library'` \| `'step'` | `'library'` | `'step'` words a rule whose counter is not among `counterSources` as "{Counter} isn't tracked in this step." and its source as "{Counter} (not tracked)"; the rule still renders, with its stored id, and keeps its remove control |
  | `counterNames` | `{ id, label }[]` | `[]` | names a rule's counter that `counterSources` lacks, else its stored id is shown |
  | `joiner` | `'and'` \| `'or'` | unset | with `combineControl={false}`, the localized word drawn above every rule after the first, as the prototype joins success rules with "and" and failure rules with "or" |
  | `adderLabel` | string | the "Rule" copy | overrides the adder button's label; C6 passes "Condition" |
  | `showFaults` | boolean | `true` | `false` hides each rule's mark, for a caller drawing them elsewhere |
  | `emptyText` / `ariaLabel` | strings | `''` | the line under an empty list, and the list's name |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange({ rules, combine })` | function | no-op | every edit, as the whole next list and combine |

  Invariants:
  - A rule's source is one `Select`: each counter (sub-line "counter"), Session number, then
    Previous action, then Active status, then Circumstance. A counter or Session number then takes
    an op and a value; Previous action takes a `SetPicker` of actions and has no "is not", because
    the rule carries only `actionIds`; Active status takes an includes / doesn't include `Select`
    (`op` `in` or `notIn`) and a `SetPicker` of statuses; Circumstance takes an is / is not
    `Select` and a `SetPicker` of circumstances.
  - A rule that does not parse, or names a counter, action, status or circumstance the lists lack,
    draws its mark, which describes its source; a Circumstance rule while circumstances are off
    draws a warning instead, and its source `Select` is not marked invalid.
  - Every edit starts from `rules` as passed, so a rule that is not an object is written back as it
    was, and removing a rule hands focus to the adder.
-->
<script>
  import { tick } from 'svelte';

  import Select from '../../../components/Select.svelte';
  import RuleRow from '../../../components/RuleRow.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import SetPicker from '../../../components/SetPicker.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { interpolate } from '../checks/checksCopy.js';
  import { arrayOrEmpty, isPlainObject } from '../../../../../utils/scalars.js';

  import FaultLine from './FaultLine.svelte';
  import { counterOpOptions } from './iterativeEffectCopy.js';
  import { isWarningFault, ruleFault } from './iterativeFieldFaults.js';

  let {
    rules = [],
    combine = 'all',
    counterSources = [],
    sourceScope = 'library',
    counterNames = [],
    actions = [],
    statuses = null,
    circumstances = null,
    circumstancesOn = false,
    combineControl = true,
    showFaults = true,
    joiner = '',
    adderLabel = '',
    emptyText = '',
    ariaLabel = '',
    text = (_key, fallback) => fallback,
    onChange = () => {},
    ...rest
  } = $props();

  const uid = $props.id();
  let root = $state(null);

  const GLYPHS = {
    counter: 'fas fa-gauge-simple-high',
    sessionCount: 'fas fa-hashtag',
    previousAction: 'fas fa-clock-rotate-left',
    status: 'fas fa-hourglass-half',
    circumstance: 'fas fa-cloud-sun',
  };

  const list = $derived(arrayOrEmpty(rules).map((rule) => (isPlainObject(rule) ? rule : {})));
  const context = $derived({
    counterIds: new Set(counterSources.map((counter) => counter.id)),
    actionIds: new Set(actions.map((action) => action.id)),
    statusIds: statuses ? new Set(statuses.map((status) => status.id)) : undefined,
    circumstanceIds: circumstances ? new Set(circumstances.map((entry) => entry.id)) : undefined,
    circumstancesOn,
  });
  const polarityOptions = $derived([
    {
      value: 'in',
      label: text('FABRICATE.Admin.Manager.Iterative.RulePolarityIn', 'includes'),
    },
    {
      value: 'notIn',
      label: text('FABRICATE.Admin.Manager.Iterative.RulePolarityNotIn', 'doesn’t include'),
    },
  ]);
  /** The list-membership sources: each names its id list, its choices and its `SetPicker` copy. */
  const listSources = $derived({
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
      polarity: polarityOptions,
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
  });

  const joinerWord = $derived(
    combineControl
      ? ''
      : joiner === 'and'
        ? text('FABRICATE.Admin.Manager.Iterative.JoinerAnd', 'and')
        : joiner === 'or'
          ? text('FABRICATE.Admin.Manager.Iterative.JoinerOr', 'or')
          : ''
  );
  const opOptions = $derived(counterOpOptions(text));
  const combineOptions = $derived([
    { value: 'all', label: text('FABRICATE.Admin.Manager.Iterative.CombineAll', 'All must hold') },
    { value: 'any', label: text('FABRICATE.Admin.Manager.Iterative.CombineAny', 'Any one') },
  ]);

  /** A counter's name from the sources, then `counterNames`, else its stored id. */
  const counterLabel = (id) =>
    (
      counterSources.find((counter) => counter.id === id) ??
      counterNames.find((counter) => counter.id === id)
    )?.label ?? String(id ?? '');

  const sourceKey = (rule) =>
    rule.source === 'counter' ? `counter:${rule.counterId}` : (rule.source ?? '');

  function sourceOptions(rule) {
    const counterWord = text('FABRICATE.Admin.Manager.Iterative.SourceCounterHint', 'counter');
    const options = counterSources.map((counter) => ({
      value: `counter:${counter.id}`,
      label: counter.label,
      hint: counterWord,
    }));
    const missing = rule.source === 'counter' && !context.counterIds.has(rule.counterId);
    if (missing) {
      options.push({
        value: sourceKey(rule),
        label:
          sourceScope === 'step'
            ? interpolate(
                text(
                  'FABRICATE.Admin.Manager.Iterative.RuleCounterUntrackedOption',
                  '{counter} (not tracked)'
                ),
                { counter: counterLabel(rule.counterId) }
              )
            : counterLabel(rule.counterId),
        hint: counterWord,
      });
    }
    const offersStatus = (statuses?.length ?? 0) > 0 || rule.source === 'status';
    const offersCircumstance =
      (circumstancesOn && (circumstances?.length ?? 0) > 0) || rule.source === 'circumstance';
    return [
      ...options,
      {
        value: 'sessionCount',
        label: text('FABRICATE.Admin.Manager.Iterative.SourceSession', 'Session number'),
      },
      {
        value: 'previousAction',
        label: text('FABRICATE.Admin.Manager.Iterative.SourcePreviousAction', 'Previous action'),
      },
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

  function ruleFromSource(rule, key) {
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

  /** The step-scope sentence for a rule whose counter is not a source, else `undefined`. */
  const untrackedSentence = (rule, fault) =>
    sourceScope === 'step' && fault.code === 'iterativeUnknownCounter'
      ? interpolate(
          text(
            'FABRICATE.Admin.Manager.Iterative.RuleCounterUntracked',
            "{counter} isn't tracked in this step."
          ),
          { counter: counterLabel(rule.counterId) }
        )
      : undefined;

  const freshRule = () =>
    counterSources.length > 0
      ? { source: 'counter', counterId: counterSources[0].id, op: '>=', value: 0 }
      : { source: 'sessionCount', op: '>=', value: 1 };

  const emit = (nextRules, nextCombine = combine) =>
    onChange({ rules: nextRules, combine: nextCombine });
  async function replaceAt(index, next) {
    const held = arrayOrEmpty(rules);
    if (next !== null) {
      emit(held.map((rule, at) => (at === index ? next : rule)));
      return;
    }
    emit(held.filter((_, at) => at !== index));
    await tick();
    root?.querySelector('[data-counter-rules-add] [data-rule-row-preset]')?.focus();
  }

  function sourceName(rule) {
    if (rule.source === 'sessionCount')
      return text('FABRICATE.Admin.Manager.Iterative.SourceSession', 'Session number');
    if (rule.source === 'previousAction')
      return text('FABRICATE.Admin.Manager.Iterative.SourcePreviousAction', 'Previous action');
    if (rule.source === 'status')
      return text('FABRICATE.Admin.Manager.Iterative.SourceStatus', 'Active status');
    if (rule.source === 'circumstance')
      return text('FABRICATE.Admin.Manager.Iterative.SourceCircumstance', 'Circumstance');
    return counterLabel(rule.counterId);
  }

  const presets = $derived([
    {
      id: 'rule',
      label: adderLabel || text('FABRICATE.Admin.Manager.Iterative.AddRule', 'Rule'),
      icon: 'fas fa-plus',
      value: freshRule,
    },
  ]);

  const head = (rule) => ({
    glyph: GLYPHS[rule.source] ?? 'fas fa-sliders',
    title: text('FABRICATE.Admin.Manager.Iterative.RuleTitle', 'When'),
    connective: true,
  });
  /** One rule's schema, its `source` step a snippet that knows the row's mark id. */
  const schemaFor = (rule, source) => ({
    head,
    steps: [
      { key: 'source', render: source },
      { key: 'predicate', render: predicateStep },
    ],
    labels: {
      remove: interpolate(
        text('FABRICATE.Admin.Manager.Iterative.RemoveRule', 'Remove {source} rule'),
        { source: sourceName(rule) }
      ),
    },
  });
  const faultIdOf = (index) => `${uid}-rule-${index}-fault`;
  const blocks = (fault) => Boolean(fault) && !isWarningFault(fault);
</script>

{#snippet sourceStep(rule, change, describedBy = '')}
  <Select
    size="inline"
    ariaLabel={text('FABRICATE.Admin.Manager.Iterative.RuleSourceLabel', 'Rule source')}
    value={sourceKey(rule)}
    options={sourceOptions(rule)}
    invalid={blocks(ruleFault(rule, context))}
    ariaDescribedBy={describedBy}
    triggerProps={{ 'data-counter-rule-source': '' }}
    onChange={(key) => change(ruleFromSource(rule, key))}
  />
{/snippet}

{#snippet predicateStep(rule, change)}
  {#if listSources[rule.source]}
    {@const list = listSources[rule.source]}
    {#if list.polarity}
      <Select
        size="inline"
        ariaLabel={text('FABRICATE.Admin.Manager.Iterative.RulePolarityLabel', 'Membership')}
        value={rule.op === 'notIn' ? 'notIn' : 'in'}
        options={list.polarity}
        triggerProps={{ 'data-counter-rule-polarity': '' }}
        onChange={(op) => change({ ...rule, op })}
      />
    {/if}
    <SetPicker
      value={arrayOrEmpty(rule[list.ids])}
      options={list.choices.map((entry) => ({ id: entry.id, label: entry.label }))}
      ariaLabel={list.label}
      searchLabel={list.search}
      emptyLabel={list.empty}
      addLabel={list.add}
      addProps={{ [list.hook]: '' }}
      onChange={(next) => change({ ...rule, [list.ids]: next })}
    />
  {:else}
    <Select
      size="inline"
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.RuleOpLabel', 'Comparison')}
      value={rule.op ?? null}
      options={opOptions}
      triggerProps={{ 'data-counter-rule-op': '' }}
      onChange={(op) => change({ ...rule, op })}
    />
    {@const names = stepperLabels(
      text('FABRICATE.Admin.Manager.Iterative.RuleValueLabel', 'Rule value')
    )}
    <Stepper
      value={rule.value ?? null}
      ariaLabel={names.ariaLabel}
      decrementLabel={names.decrementLabel}
      incrementLabel={names.incrementLabel}
      inputProps={{ 'data-counter-rule-value': '' }}
      onChange={(value) => change({ ...rule, value })}
    />
  {/if}
{/snippet}

<div class="manager-iterative-rules" bind:this={root} data-counter-rules {...rest}>
  {#if combineControl && list.length > 1}
    <SegmentedControl
      options={combineOptions}
      value={combine}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.CombineLabel', 'Rules combine')}
      optionDataAttr="data-counter-rules-combine"
      onChange={(next) => emit(arrayOrEmpty(rules), next)}
    />
  {/if}
  {#if list.length === 0 && emptyText}
    <p class="manager-iterative-rules-empty" data-counter-rules-empty>{emptyText}</p>
  {/if}
  {#if list.length > 0}
    <div class="manager-iterative-rules-list" role="list" aria-label={ariaLabel || undefined}>
      {#each list as rule, index (index)}
        {@const fault = ruleFault(rule, context)}
        {#snippet describedSource(value, change)}
          {@render sourceStep(value, change, showFaults && fault ? faultIdOf(index) : '')}
        {/snippet}
        <div class="manager-iterative-rules-item" role="listitem">
          {#if joinerWord && index > 0}
            <span class="manager-iterative-rules-joiner" data-counter-rules-joiner={joiner}
              >{joinerWord}</span
            >
          {/if}
          <RuleRow
            schema={schemaFor(rule, describedSource)}
            value={rule}
            data-counter-rule={index}
            onChange={(next) => replaceAt(index, next)}
          />
          <FaultLine
            faults={showFaults && fault ? [fault] : []}
            id={faultIdOf(index)}
            sentence={(held) => untrackedSentence(rule, held)}
            {text}
          />
        </div>
      {/each}
    </div>
  {/if}
  <RuleRow
    schema={{}}
    value={null}
    {presets}
    data-counter-rules-add
    onChange={(next) => emit([...arrayOrEmpty(rules), next])}
  />
</div>

<style>
  .manager-iterative-rules,
  .manager-iterative-rules-list,
  .manager-iterative-rules-item {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-rules-joiner {
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
    font-weight: 600;
    text-transform: uppercase;
  }

  .manager-iterative-rules-empty {
    margin: 0;
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
    line-height: 1.5;
  }
</style>
