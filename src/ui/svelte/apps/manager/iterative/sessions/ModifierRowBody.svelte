<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Field, Select, SearchablePopover, ActionExpressionField, RuleSentence and CounterRuleList for one Modifier on the Sessions screen rather than offered as a vocabulary member -->
<!--
  The always-open body of one Modifier (an Action Adjustment) on the Sessions screen: its name, the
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
  | `marks` | `{ code, severity }[]` | `[]` | this Modifier's readiness marks |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes one key; answers `false` when refused |

  Invariants:
  - "All counters" is written as `counterId: null`.
  - An empty While is said once, as the rule list's empty line, and is not a fault.
  - A Modifier that cannot be read states no summary, so no sentence guesses its change.
  - The name and amount show what was typed until the library echoes it back, so a write in
    flight never rewinds them; a refused write gives them back to the library.
-->
<script>
  import Field from '../../../../components/Field.svelte';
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
    modifierCounterOptions,
    modifierFromGroups,
    modifierFromLabel,
    modifierFromOptions,
    modifierOpOptions,
    modifierSentence,
    modifierTargetOptions,
  } from './modifierCopy.js';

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
    modifierFromOptions({ categories, actions, from: entry.from }, text)
  );
  const fromId = $derived(fromSelectedId(fromOptions, entry.from));
  const fromLabel = $derived(modifierFromLabel(fromOptions, fromId, text));
  const sentence = $derived(unreadable ? null : modifierSentence(entry, { counters, actions }));
  const when = $derived(entry.when ?? {});
  const rules = $derived(arrayOrEmpty(when.rules));

  async function write(patch, release) {
    if ((await onUpdate(patch)) === false) release();
  }

  function writeWhen({ rules: next, combine }) {
    onUpdate({ when: { combine, rules: next } });
  }
</script>

<div class="manager-iterative-modifier-body" data-iterative-modifier-body={entry.id}>
  <Field as="label">
    <span>{text('FABRICATE.Admin.Manager.Iterative.Modifiers.Name', 'Name')}</span>
    <input
      type="text"
      data-iterative-modifier-name={entry.id}
      placeholder={text(
        'FABRICATE.Admin.Manager.Iterative.Modifiers.NamePlaceholder',
        'Modifier name'
      )}
      value={typedName ?? entry.name ?? ''}
      oninput={(event) => (typedName = event.currentTarget.value)}
      onchange={(event) => write({ name: event.currentTarget.value }, () => (typedName = null))}
    />
  </Field>

  <div class="manager-iterative-modifier-head">
    <Kicker>{text('FABRICATE.Admin.Manager.Iterative.Modifiers.Effect', 'Effect')}</Kicker>
  </div>
  <div class="manager-iterative-modifier-line" data-iterative-modifier-effect>
    <Select
      size="inline"
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Modifiers.OpLabel', 'Change')}
      value={entry.op ?? null}
      options={modifierOpOptions(text)}
      invalid={unreadable}
      ariaDescribedBy={unreadable ? rowFaultId : ''}
      triggerProps={{ 'data-iterative-modifier-op': '' }}
      onChange={(op) => onUpdate({ op })}
    />
    <IterativeWord>{text('FABRICATE.Admin.Manager.Iterative.Modifiers.The', 'the')}</IterativeWord>
    <Select
      size="inline"
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Modifiers.TargetLabel', 'What it changes')}
      value={entry.target ?? null}
      options={modifierTargetOptions(text)}
      triggerProps={{ 'data-iterative-modifier-target': '' }}
      onChange={(target) => onUpdate({ target })}
    />
    <IterativeWord>{text('FABRICATE.Admin.Manager.Iterative.Modifiers.Of', 'of')}</IterativeWord>
    <Select
      size="inline"
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Modifiers.CounterLabel', 'Counter')}
      value={entry.counterId ?? ALL_COUNTERS}
      options={modifierCounterOptions(counters, entry.counterId, text)}
      triggerProps={{ 'data-iterative-modifier-counter': '' }}
      onChange={(counterId) =>
        onUpdate({ counterId: counterId === ALL_COUNTERS ? null : counterId })}
    />
    <IterativeWord>{text('FABRICATE.Admin.Manager.Iterative.Modifiers.From', 'from')}</IterativeWord
    >
    <SearchablePopover
      value={fromId}
      options={fromOptions}
      optionGroups={modifierFromGroups(text)}
      triggerButton={{ role: 'neutral', size: '28' }}
      triggerLabel={fromLabel}
      triggerProps={{ 'data-iterative-modifier-from': '' }}
      ariaLabel={interpolate(
        text(
          'FABRICATE.Admin.Manager.Iterative.Modifiers.FromNamed',
          'Actions it applies to: {value}'
        ),
        { value: fromLabel }
      )}
      panelLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Modifiers.FromLabel',
        'Actions it applies to'
      )}
      searchLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Modifiers.FromSearch',
        'Search actions and categories'
      )}
      searchPlaceholder={text(
        'FABRICATE.Admin.Manager.Iterative.Modifiers.FromSearch',
        'Search actions and categories'
      )}
      onSelect={(id) => onUpdate({ from: fromOfOption(id) })}
    />
    <IterativeWord>{text('FABRICATE.Admin.Manager.Iterative.Modifiers.By', 'by')}</IterativeWord>
    <ActionExpressionField
      value={typedAmount ?? String(entry.amount ?? '')}
      {profile}
      {counters}
      circumstances={circumstancesOn ? (circumstances ?? []) : []}
      {recipeValues}
      faults={amountFaults}
      kind="modifier"
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Modifiers.AmountLabel', 'Modifier amount')}
      {text}
      onChange={(amount) => {
        typedAmount = amount;
        write({ amount }, () => (typedAmount = null));
      }}
    />
  </div>
  <FaultLine
    faults={rowFaults}
    id={rowFaultId}
    sentence={(fault) => iterativeIssueSentence(fault, text) || undefined}
    {text}
  />
  {#if sentence}
    <RuleSentence class="manager-iterative-modifier-summary" {sentence} data-rule-sentence />
  {/if}

  <div class="manager-iterative-modifier-when">
    <Kicker>{text('FABRICATE.Admin.Manager.Iterative.Modifiers.While', 'While')}</Kicker>
    <div data-iterative-modifier-always={rules.length === 0 ? '' : undefined}>
      <CounterRuleList
        {rules}
        combine={when.combine ?? 'all'}
        counterSources={counters}
        {actions}
        {statuses}
        {circumstances}
        {circumstancesOn}
        emptyText={text(
          'FABRICATE.Admin.Manager.Iterative.Modifiers.Always',
          'No rule yet, so it always applies.'
        )}
        ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Modifiers.While', 'While')}
        {text}
        data-iterative-modifier-rules
        onChange={writeWhen}
      />
    </div>
  </div>
</div>

<style>
  .manager-iterative-modifier-body,
  .manager-iterative-modifier-when {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-modifier-body {
    gap: var(--fab-space-3);
  }

  .manager-iterative-modifier-line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-2);
  }

  .manager-iterative-modifier-body :global(.manager-iterative-modifier-summary) {
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
    line-height: 1.5;
  }
</style>
