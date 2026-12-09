<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of RuleRow, Select, Stepper and SetPicker over C2's CounterRule, shared by the action editor and recipe authoring rather than offered as a vocabulary member -->
<!--
  The list of `CounterRule`s a Crafting Action's availability, an effect's workpiece rules,
  a recipe step's rules (`IterativeStepConfig.svelte`) and a result set's Produced when lines
  (`ProducedWhenLines.svelte`) share: one inline `RuleRow` per rule, and the dashed "Rule" adder.
  It is the one `RuleRow` wrapper for `CounterRule`s, so a caller never builds a rule row itself.

  Props (the contract `IterativeStepConfig.svelte` and `ProducedWhenLines.svelte` import):
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rules` / `combine` | `CounterRule[]` / `'all'` \| `'any'` | `[]` / `'all'` | the rules as drafted, and how they combine |
  | `counterSources` | `{ id, label }[]` | `[]` | the counter sources, which a caller narrows, so it is never read from the store |
  | `actions` | `{ id, label }[]` | `[]` | the actions a Previous action rule may name |
  | `statuses` | `{ id, label }[]` | unset | the statuses an Active status rule may name; the source is offered only when it is non-empty, and a rule that already names one keeps its row; unset judges no status rule's ids, `[]` marks every one unknown |
  | `circumstances` | `{ id, label }[]` | unset | the circumstances a Circumstance rule may name, listed on or off; unset judges no circumstance rule |
  | `circumstancesOn` | boolean | `false` | the Circumstance source is offered only while on with `circumstances` non-empty, and a rule that already reads it keeps its row and, while off, its warning |
  | `combineControl` | boolean | `true` | `false` hides the All/Any control, for a caller whose `combine` is set elsewhere |
  | `sourceScope` | `'library'` \| `'step'` | `'library'` | `'step'` words a rule whose counter is not among `counterSources` as "{Counter} isn't tracked in this step." and its source as "{Counter} (not tracked)"; the rule still renders, with its stored id, and keeps its remove control |
  | `counterNames` | `{ id, label }[]` | `[]` | names a rule's counter that `counterSources` lacks, else its stored id is shown |
  | `joiner` | `'and'` \| `'or'` | unset | with `combineControl={false}`, the localized word drawn above every rule after the first; success rules join with "and" and failure rules with "or" |
  | `adderLabel` | string | the "Rule" copy | overrides the adder button's label; `IterativeStepConfig.svelte` and `ProducedWhenLines.svelte` pass "Condition" as its fallback |
  | `boxed` | boolean | `false` | each rule is its own bordered row, left-aligned with a quiet cross at the end, no glyph or leading "When", and the `joiner` word leading every row after the first instead of standing above it; `IterativeStepConfig.svelte`'s success and failure rules |
  | `columns` | boolean | `false` | with `boxed`, the rules lie up to three to a line, none narrower than a rule's whole chain (one on a narrow card), rather than one to a line; the Crafting Action editor's counter rules |
  | `outcome` | boolean | `false` | the rules decide an outcome, so the source `Select` omits Session number and Previous action; a step's Ends when rules |
  | `leadWord` | boolean | `true` | `false` draws no leading "When" before each rule, for a caller whose own heading already says it (`ProducedWhenLines.svelte`) |
  | `showFaults` | boolean | `true` | `false` hides each rule's mark, for a caller drawing them elsewhere |
  | `emptyText` / `ariaLabel` | strings | `''` | the line under an empty list, and the list's name |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange({ rules, combine })` | function | no-op | every edit, as the whole next list and combine |

  Invariants:
  - A rule's source is one `Select`: each counter (sub-line "counter"), Session number, Previous
    action, Active status, then Circumstance. A counter or Session number takes an op and a value;
    Previous action takes a `SetPicker` of actions and has no "is not", because the rule carries
    only `actionIds`; Active status takes an includes / doesn't include `Select` and a `SetPicker`
    of statuses; Circumstance takes an is / is not `Select` and a `SetPicker` of circumstances.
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
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';

  import {
    RULE_GLYPHS,
    freshRule,
    listSources,
    ruleContext,
    ruleCounterLabel,
    ruleFromSource,
    ruleJoinerWord,
    ruleList,
    ruleSourceKey,
    ruleSourceName,
    ruleSourceOptions,
  } from './counterRuleSources.js';
  import FaultLine from './FaultLine.svelte';
  import { untrackedCounterSentence } from './iterativeFaultCopy.js';
  import { combineOptions, counterOpOptions } from './iterativeEffectCopy.js';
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
    leadWord = true,
    boxed = false,
    columns = false,
    outcome = false,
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

  const list = $derived(ruleList(rules));
  const context = $derived(
    ruleContext({ counterSources, actions, statuses, circumstances, circumstancesOn })
  );
  const sources = $derived(listSources({ actions, statuses, circumstances }, text));
  const joinerWord = $derived(ruleJoinerWord({ combineControl, joiner }, text));
  const opOptions = $derived(counterOpOptions(text));
  const combineChoices = $derived(combineOptions(text));
  const counterLabel = (id) => ruleCounterLabel(id, counterSources, counterNames);
  const sourceOptions = (rule) =>
    ruleSourceOptions(
      rule,
      {
        counterSources,
        counterNames,
        statuses,
        circumstances,
        circumstancesOn,
        sourceScope,
        context,
        outcome,
      },
      text
    );

  /** The step-scope sentence for a rule whose counter is not a source, else `undefined`. */
  const untrackedSentence = (rule, fault) =>
    sourceScope === 'step' && fault.code === 'iterativeUnknownCounter'
      ? untrackedCounterSentence(counterLabel(rule.counterId), text)
      : undefined;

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

  const presets = $derived([
    {
      id: 'rule',
      label: adderLabel || text('FABRICATE.Admin.Manager.Iterative.AddRule', 'Rule'),
      icon: 'fas fa-plus',
      value: () => freshRule(counterSources),
    },
  ]);

  const head = (rule, index) =>
    boxed
      ? { glyph: '', title: index > 0 ? joinerWord : '', connective: true }
      : {
          glyph: RULE_GLYPHS[rule.source] ?? 'fas fa-sliders',
          title: leadWord ? text('FABRICATE.Admin.Manager.Iterative.RuleTitle', 'When') : '',
          connective: true,
        };
  /** One rule's schema, its `source` step a snippet that knows the row's mark id. */
  const schemaFor = (rule, source, index) => ({
    head: (value) => head(value, index),
    boxed,
    steps: [
      { key: 'source', render: source },
      { key: 'predicate', render: predicateStep },
    ],
    labels: {
      remove: interpolate(
        text('FABRICATE.Admin.Manager.Iterative.RemoveRule', 'Remove {source} rule'),
        { source: ruleSourceName(rule, { counterSources, counterNames }, text) }
      ),
    },
  });
  const faultIdOf = (index) => `${uid}-rule-${index}-fault`;
  const blocks = (fault) => Boolean(fault) && !isWarningFault(fault);
</script>

{#snippet sourceStep(rule, change, describedBy = '')}
  <Select
    size="inline"
    fill={columns}
    class="manager-iterative-rule-source"
    ariaLabel={text('FABRICATE.Admin.Manager.Iterative.RuleSourceLabel', 'Rule source')}
    value={ruleSourceKey(rule)}
    options={sourceOptions(rule)}
    invalid={blocks(ruleFault(rule, context))}
    ariaDescribedBy={describedBy}
    triggerProps={{ 'data-counter-rule-source': '' }}
    onChange={(key) => change(ruleFromSource(rule, key))}
  />
{/snippet}

{#snippet predicateStep(rule, change)}
  {#if sources[rule.source]}
    {@const list = sources[rule.source]}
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
      fill={columns}
      class="manager-iterative-rule-op"
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.RuleOpLabel', 'Comparison')}
      value={rule.op ?? null}
      options={opOptions}
      minWidth={140}
      triggerProps={{ 'data-counter-rule-op': '' }}
      onChange={(op) => change({ ...rule, op })}
    />
    {@const names = stepperLabels(
      text('FABRICATE.Admin.Manager.Iterative.RuleValueLabel', 'Rule value')
    )}
    <span class="manager-iterative-rule-value">
      <Stepper
        value={rule.value ?? null}
        ariaLabel={names.ariaLabel}
        decrementLabel={names.decrementLabel}
        incrementLabel={names.incrementLabel}
        inputProps={{ 'data-counter-rule-value': '' }}
        onChange={(value) => change({ ...rule, value })}
      />
    </span>
  {/if}
{/snippet}

<div
  class={['manager-iterative-rules', columns && 'has-columns']}
  bind:this={root}
  data-counter-rules
  {...rest}
>
  {#if combineControl && list.length > 1}
    <div class="manager-iterative-rules-combine">
      <SegmentedControl
        options={combineChoices}
        value={combine}
        ariaLabel={text('FABRICATE.Admin.Manager.Iterative.CombineLabel', 'Rules combine')}
        optionDataAttr="data-counter-rules-combine"
        onChange={(next) => emit(arrayOrEmpty(rules), next)}
      />
    </div>
  {/if}
  {#if list.length === 0 && emptyText}
    <p class="manager-iterative-rules-empty" data-counter-rules-empty>{emptyText}</p>
  {/if}
  {#if list.length > 0}
    <div
      class={['manager-iterative-rules-list', columns && 'is-columns']}
      role="list"
      aria-label={ariaLabel || undefined}
    >
      {#each list as rule, index (index)}
        {@const fault = ruleFault(rule, context)}
        {#snippet describedSource(value, change)}
          {@render sourceStep(value, change, showFaults && fault ? faultIdOf(index) : '')}
        {/snippet}
        <div class="manager-iterative-rules-item" role="listitem">
          {#if joinerWord && index > 0 && !boxed}
            <span class="manager-iterative-rules-joiner" data-counter-rules-joiner={joiner}
              >{joinerWord}</span
            >
          {/if}
          <RuleRow
            schema={schemaFor(rule, describedSource, index)}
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

  /* The combine control keeps its own width rather than stretching across the card. */
  .manager-iterative-rules-combine {
    justify-self: start;
    max-width: 100%;
  }

  /* Three boxed rules to a line, one to a line once the card is narrow. */
  .manager-iterative-rules.has-columns {
    container: fabricate-counter-rules / inline-size;
  }

  .manager-iterative-rules-list.is-columns {
    /* Up to three to a line, none narrower than a rule's whole chain, so no rule wraps. */
    grid-template-columns: repeat(
      auto-fill,
      minmax(max(23rem, calc((100% - 2 * var(--fab-space-2)) / 3)), 1fr)
    );
    align-items: start;
  }

  @container fabricate-counter-rules (max-width: 34rem) {
    .manager-iterative-rules-list.is-columns {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* In a column the quiet cross sits at the box's end, centred on its height, so it never wraps onto a line of its own. */
  .manager-iterative-rules-list.is-columns :global(.fabricate-rule-row-line.is-boxed) {
    position: relative;
    padding-inline-end: var(--fab-space-6);
  }

  .manager-iterative-rules-list.is-columns :global(.fabricate-rule-row-remove) {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-end: 2px;
    transform: translateY(-50%);
    margin: 0;
  }

  /* The first select keeps room for a counter's whole name rather than clipping it. */
  .manager-iterative-rules :global(.manager-iterative-rule-source) {
    min-width: 10rem;
  }

  /* In a column the source and the comparison share whatever the box has to spare, so the chain
     fills the card up to the cross; the stepper keeps its own width. */
  .manager-iterative-rules-list.is-columns :global(.manager-iterative-rule-source),
  .manager-iterative-rules-list.is-columns :global(.manager-iterative-rule-op) {
    flex: 1 1 0;
    width: auto;
  }

  .manager-iterative-rules-list.is-columns :global(.manager-iterative-rule-op) {
    min-width: 6rem;
  }

  /* The value keeps its stepper's own width beside the source and comparison that share the rest. */
  .manager-iterative-rules-list.is-columns .manager-iterative-rule-value {
    display: inline-flex;
    flex: 0 0 auto;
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
