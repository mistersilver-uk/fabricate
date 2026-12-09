<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Field, Select, SearchablePopover, ActionExpressionField, RuleSentence and CounterRuleList for one Action Adjustment on the Sessions screen rather than offered as a vocabulary member -->
<!--
  The always-open body of one Action Adjustment on the Sessions screen: its name, the
  effect sentence (change, what, counter, the actions it applies to, amount), its summary and its
  While rules. Edits apply as they are made through `onUpdate(patch)`, so there is no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `entry` | the stored Action Adjustment | — | `{ id, name, op, target, counterId, from, amount, when }` |
  | `counters` / `actions` / `statuses` | `{ id, label }[]` | `[]` | what it may name and its rules may read |
  | `categories` | string[] | `[]` | the action categories "from" offers |
  | `circumstances` / `circumstancesOn` | `{ id, label }[]` / boolean | `null` / `false` | as `CounterRuleList` takes them; the amount offers them as tokens only while on |
  | `recipeValues` | `{ id, label }[]` | `[]` | each offered to the amount as `@recipe.<id>` |
  | `marks` | `{ code, severity }[]` | `[]` | this Action Adjustment's readiness marks |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes one key; answers `false` when refused |

  Invariants:
  - "All counters" is written as `counterId: null`.
  - An empty While is said once, as the rule list's empty line, and is not a fault.
  - An Action Adjustment that cannot be read states no summary, so no sentence guesses its change.
  - The name and amount show what was typed until the library echoes it back, so a write in
    flight never rewinds them; a refused write gives them back to the library.
-->
<script>
  import Field from '../../../../components/Field.svelte';
  import IconButton from '../../../../components/IconButton.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import RuleSentence from '../../../../components/RuleSentence.svelte';
  import SearchablePopover from '../../../../components/SearchablePopover.svelte';
  import Select from '../../../../components/Select.svelte';
  import { arrayOrEmpty } from '../../../../../../utils/scalars.js';
  import { interpolate } from '../../checks/checksCopy.js';

  import ActionExpressionField from '../ActionExpressionField.svelte';
  import CounterRuleList from '../CounterRuleList.svelte';
  import { ruleContext } from '../counterRuleSources.js';
  import FaultLine from '../FaultLine.svelte';
  import IterativeWord from '../IterativeWord.svelte';
  import { expressionFaults } from '../iterativeFieldFaults.js';
  import { iterativeIssueSentence } from '../iterativeFaultCopy.js';
  import {
    ALL_COUNTERS,
    fromOfOption,
    fromSelectedId,
    actionAdjustmentCounterOptions,
    actionAdjustmentFromGroups,
    actionAdjustmentFromLabel,
    actionAdjustmentFromOptions,
    actionAdjustmentOpOptions,
    actionAdjustmentSentence,
    actionAdjustmentTargetOptions,
  } from './actionAdjustmentCopy.js';

  let {
    entry,
    counters = [],
    actions = [],
    statuses = [],
    categories = [],
    circumstances = null,
    circumstancesOn = false,
    recipeValues = [],
    marks = [],
    showName = true,
    statusId = '',
    removeLabel = '',
    onRemove = null,
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  // The row-level codes; rule marks are the rule list's and amount marks the amount field's.
  const ROW_CODES = new Set([
    'iterativeInvalidAdjustment',
    'iterativeAdjustmentMatchesNothing',
    'iterativeUnknownRecipeValue',
    'iterativeUnknownStatus',
  ]);

  const uid = $props.id();
  const rowFaultId = `${uid}-row-fault`;
  let typedName = $state(null);
  let typedAmount = $state(null);

  $effect(() => {
    if (typedName !== null && typedName.trim() === (entry.name ?? '')) typedName = null;
    if (typedAmount !== null && typedAmount === String(entry.amount ?? '')) typedAmount = null;
  });

  const unreadable = $derived(marks.some((mark) => mark.code === 'iterativeInvalidAdjustment'));
  const rowFaults = $derived(marks.filter((mark) => ROW_CODES.has(mark.code)));
  const profile = $derived(entry.target === 'cost' ? 'cost' : 'actionAdjustment');
  const amountFaults = $derived(
    unreadable || typeof entry.amount !== 'string'
      ? []
      : expressionFaults(
          entry.amount,
          profile,
          ruleContext({
            counterSources: counters,
            actions,
            statuses: null,
            circumstances,
            circumstancesOn,
          })
        )
  );
  const fromOptions = $derived(
    actionAdjustmentFromOptions({ categories, actions, from: entry.from }, text)
  );
  const fromId = $derived(fromSelectedId(fromOptions, entry.from));
  const fromLabel = $derived(actionAdjustmentFromLabel(fromOptions, fromId, text));
  const sentence = $derived(
    unreadable ? null : actionAdjustmentSentence(entry, { counters, actions, categories })
  );
  const when = $derived(entry.when ?? {});
  const allRules = $derived(arrayOrEmpty(when.rules));
  // Inside a Status the rule that ties the adjustment to it is implied by where it is drawn, so
  // it is kept in the stored list but neither shown nor offered, and the rest all must hold.
  const tie = (rule) =>
    Boolean(statusId) &&
    rule?.source === 'status' &&
    rule.op !== 'notIn' &&
    arrayOrEmpty(rule.statusIds).length === 1 &&
    rule.statusIds[0] === statusId;
  const tied = $derived(allRules.filter(tie));
  const rules = $derived(allRules.filter((rule) => !tie(rule)));

  async function write(patch, release) {
    if ((await onUpdate(patch)) === false) release();
  }

  function writeWhen({ rules: next, combine }) {
    onUpdate({
      when: { combine: statusId ? 'all' : combine, rules: [...tied, ...next] },
    });
  }
</script>

<div class="manager-iterative-adjustment-body" data-iterative-adjustment-body={entry.id}>
  {#if showName}
    <Field as="label">
      <span>{text('FABRICATE.Admin.Manager.Iterative.Adjustments.Name', 'Name')}</span>
      <input
        type="text"
        data-iterative-adjustment-name={entry.id}
        placeholder={text(
          'FABRICATE.Admin.Manager.Iterative.Adjustments.NamePlaceholder',
          'Adjustment name'
        )}
        value={typedName ?? entry.name ?? ''}
        oninput={(event) => (typedName = event.currentTarget.value)}
        onchange={(event) => write({ name: event.currentTarget.value }, () => (typedName = null))}
      />
    </Field>
  {/if}

  <div class="manager-iterative-adjustment-head">
    <Kicker>{text('FABRICATE.Admin.Manager.Iterative.Adjustments.Effect', 'Effect')}</Kicker>
  </div>
  <div class="manager-iterative-adjustment-line" data-iterative-adjustment-effect>
    <Select
      size="inline"
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Adjustments.OpLabel', 'Change')}
      value={entry.op ?? null}
      options={actionAdjustmentOpOptions(text)}
      invalid={unreadable}
      ariaDescribedBy={unreadable ? rowFaultId : ''}
      triggerProps={{ 'data-iterative-adjustment-op': '' }}
      onChange={(op) => onUpdate({ op })}
    />
    <IterativeWord>{text('FABRICATE.Admin.Manager.Iterative.Adjustments.The', 'the')}</IterativeWord
    >
    <Select
      size="inline"
      ariaLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Adjustments.TargetLabel',
        'What it changes'
      )}
      value={entry.target ?? null}
      options={actionAdjustmentTargetOptions(text)}
      triggerProps={{ 'data-iterative-adjustment-target': '' }}
      onChange={(target) => onUpdate({ target })}
    />
    <IterativeWord>{text('FABRICATE.Admin.Manager.Iterative.Adjustments.Of', 'of')}</IterativeWord>
    <Select
      size="inline"
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Adjustments.CounterLabel', 'Counter')}
      value={entry.counterId ?? ALL_COUNTERS}
      options={actionAdjustmentCounterOptions(counters, entry.counterId, text)}
      triggerProps={{ 'data-iterative-adjustment-counter': '' }}
      onChange={(counterId) =>
        onUpdate({ counterId: counterId === ALL_COUNTERS ? null : counterId })}
    />
    <IterativeWord
      >{text('FABRICATE.Admin.Manager.Iterative.Adjustments.From', 'from')}</IterativeWord
    >
    <SearchablePopover
      value={fromId}
      options={fromOptions}
      optionGroups={actionAdjustmentFromGroups(text)}
      triggerButton={{ role: 'neutral', size: '30' }}
      triggerLabel={fromLabel}
      triggerProps={{ 'data-iterative-adjustment-from': '' }}
      ariaLabel={interpolate(
        text(
          'FABRICATE.Admin.Manager.Iterative.Adjustments.FromNamed',
          'Actions it applies to: {value}'
        ),
        { value: fromLabel }
      )}
      panelLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Adjustments.FromLabel',
        'Actions it applies to'
      )}
      searchLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Adjustments.FromSearch',
        'Search actions and categories'
      )}
      searchPlaceholder={text(
        'FABRICATE.Admin.Manager.Iterative.Adjustments.FromSearch',
        'Search actions and categories'
      )}
      onSelect={(id) => onUpdate({ from: fromOfOption(id) })}
    />
    <IterativeWord>{text('FABRICATE.Admin.Manager.Iterative.Adjustments.By', 'by')}</IterativeWord>
    <ActionExpressionField
      value={typedAmount ?? String(entry.amount ?? '')}
      {profile}
      {counters}
      circumstances={circumstancesOn ? (circumstances ?? []) : []}
      {recipeValues}
      faults={amountFaults}
      kind="adjustment"
      tokens={false}
      ariaLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Adjustments.AmountLabel',
        'Adjustment amount'
      )}
      {text}
      onChange={(amount) => {
        typedAmount = amount;
        write({ amount }, () => (typedAmount = null));
      }}
    />
    {#if onRemove}
      <IconButton
        role="danger"
        icon="fas fa-trash"
        ariaLabel={removeLabel}
        data-iterative-adjustment-remove={entry.id}
        onclick={onRemove}
      />
    {/if}
  </div>
  <FaultLine
    faults={rowFaults}
    id={rowFaultId}
    sentence={(fault) => iterativeIssueSentence(fault, text) || undefined}
    {text}
  />
  {#if sentence}
    <RuleSentence class="manager-iterative-adjustment-summary" {sentence} data-rule-sentence />
  {/if}

  <div class="manager-iterative-adjustment-when">
    <Kicker>{text('FABRICATE.Admin.Manager.Iterative.Adjustments.While', 'While')}</Kicker>
    <div data-iterative-adjustment-always={rules.length === 0 ? '' : undefined}>
      <CounterRuleList
        {rules}
        boxed
        columns
        combine={statusId ? 'all' : (when.combine ?? 'all')}
        combineControl={!statusId}
        joiner={statusId ? 'and' : ''}
        counterSources={counters}
        {actions}
        statuses={statusId ? [] : statuses}
        {circumstances}
        {circumstancesOn}
        emptyText={statusId
          ? text(
              'FABRICATE.Admin.Manager.Iterative.Adjustments.AlwaysInStatus',
              'No extra rule, so it applies whenever the status is active.'
            )
          : text(
              'FABRICATE.Admin.Manager.Iterative.Adjustments.Always',
              'No rule yet, so it always applies.'
            )}
        ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Adjustments.While', 'While')}
        {text}
        data-iterative-adjustment-rules
        onChange={writeWhen}
      />
    </div>
  </div>
</div>

<style>
  .manager-iterative-adjustment-body,
  .manager-iterative-adjustment-when {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-adjustment-body {
    gap: var(--fab-space-3);
  }

  .manager-iterative-adjustment-line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-2);
  }

  .manager-iterative-adjustment-body :global(.manager-iterative-adjustment-summary) {
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
    line-height: 1.5;
  }
</style>
