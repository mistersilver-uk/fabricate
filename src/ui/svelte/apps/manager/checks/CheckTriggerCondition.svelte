<!-- Svelte 5 runes mode -->
<!--
  One trigger's condition step: what it watches, and the value it compares. Its kinds, dice
  groups, aggregates and operators are the caller's localized options, so each check offers only
  the kinds it can read; an `outcomeTier` condition lists the active tiers as pills instead.

  Props: `trigger`, `change(next)` from the `RuleRow` step, `kindOptions`, `diceGroupRows`,
  `aggregateOptions`, `operatorOptions`, `outcomeOptions` (the active tiers), `unnamedTier` and
  `onKind(trigger, kind)`, which returns the trigger with that kind's default condition.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import Select from '../../../components/Select.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let {
    trigger,
    change,
    kindOptions = [],
    diceGroupRows = [],
    aggregateOptions = [],
    operatorOptions = [],
    outcomeOptions = [],
    unnamedTier = '',
    onKind,
  } = $props();

  function withCondition(trigger, patch) {
    return { ...trigger, condition: { ...(trigger.condition || {}), ...patch } };
  }

  function isOutcomeSelected(condition, id) {
    return Array.isArray(condition?.tierIds) && condition.tierIds.includes(id);
  }

  function withOutcomeTierToggled(trigger, optionId) {
    const current = Array.isArray(trigger?.condition?.tierIds) ? trigger.condition.tierIds : [];
    const next = current.includes(optionId)
      ? current.filter((value) => value !== optionId)
      : [...current, optionId];
    return withCondition(trigger, { tierIds: next });
  }

  const conditionValueLabel = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.Value', 'Value')
  );
  const condition = $derived(trigger.condition || {});
  // A d100 face is a whole number from 1 to 100: save drops any other trigger, effects and all.
  const face = $derived(condition.type === 'd100Face');

  /** The typed value as staged: a face clamped to a whole 1 to 100, a cleared face left alone. */
  function typeValue(input) {
    if (!face) return change(withCondition(trigger, { value: Number(input.value) || 0 }));
    if (input.value.trim() === '') return;
    const value = Math.min(100, Math.max(1, Math.round(Number(input.value)) || 1));
    input.value = String(value);
    change(withCondition(trigger, { value }));
  }
</script>

<div class="manager-checks-breakage-condition">
  <!-- A `<div>` per cell rather than the `<label>` it was, for `Select.svelte`'s own
   `<div>`-host reason; the caption names the trigger off the id the card body keys on. -->
  <Field as="div">
    <span id={`fab-trigger-${trigger.id}-when`}
      >{localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.ConditionType', 'When')}</span
    >
    <Select
      size="inline"
      value={condition.type || 'rollTotal'}
      options={kindOptions}
      ariaLabelledBy={`fab-trigger-${trigger.id}-when`}
      minWidth={140}
      triggerProps={{ 'data-trigger-condition-type': '' }}
      onChange={(next) => change(onKind(trigger, next))}
    />
  </Field>

  {#if condition.type === 'diceGroup'}
    <Field as="div">
      <span id={`fab-trigger-${trigger.id}-group`}
        >{localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.Group', 'Group')}</span
      >
      <Select
        size="inline"
        value={String(condition.groupId ?? '')}
        options={diceGroupRows}
        ariaLabelledBy={`fab-trigger-${trigger.id}-group`}
        minWidth={140}
        triggerProps={{ 'data-trigger-group': '' }}
        onChange={(next) => change(withCondition(trigger, { groupId: Number(next) }))}
      />
    </Field>
    <Field as="div">
      <span id={`fab-trigger-${trigger.id}-aggregate`}
        >{localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.Aggregate', 'Measure')}</span
      >
      <Select
        size="inline"
        value={condition.aggregate || 'anyDie'}
        options={aggregateOptions}
        ariaLabelledBy={`fab-trigger-${trigger.id}-aggregate`}
        minWidth={140}
        triggerProps={{ 'data-trigger-aggregate': '' }}
        onChange={(next) => change(withCondition(trigger, { aggregate: next }))}
      />
    </Field>
  {/if}

  {#if condition.type === 'outcomeTier'}
    <div
      class="fab-cluster"
      data-gap="2"
      role="group"
      aria-label={localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.Tiers', 'Outcome tiers')}
    >
      {#if outcomeOptions.length === 0}
        <p class="manager-muted" data-trigger-no-tiers>
          {localizeOr(
            'FABRICATE.Admin.Manager.Checks.Breakage.NoTiers',
            'Add named outcome tiers to target them.'
          )}
        </p>
      {:else}
        {#each outcomeOptions as option (option.id)}
          <button
            type="button"
            data-keyboard-focus="true"
            class={`manager-checks-state-pill ${isOutcomeSelected(condition, option.id) ? 'is-positive' : 'is-negative'}`}
            data-trigger-tier={option.id}
            aria-pressed={isOutcomeSelected(condition, option.id)}
            onclick={() => change(withOutcomeTierToggled(trigger, option.id))}
          >
            {option.name || unnamedTier}
          </button>
        {/each}
      {/if}
    </div>
  {:else}
    <Field as="div">
      <span id={`fab-trigger-${trigger.id}-operator`}
        >{localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.Operator', 'Is')}</span
      >
      <Select
        size="inline"
        value={condition.operator || '=='}
        options={operatorOptions}
        ariaLabelledBy={`fab-trigger-${trigger.id}-operator`}
        minWidth={140}
        triggerProps={{ 'data-trigger-operator': '' }}
        onChange={(next) => change(withCondition(trigger, { operator: next }))}
      />
    </Field>
    <!-- A PLAIN NUMBER FIELD: a threshold is typed rather than walked to, and reaching 20 from
         1 is nineteen clicks. `Stepper` still owns the tier-step operand below. -->
    <Field as="label" class="manager-checks-trigger-value">
      <span>{conditionValueLabel}</span>
      <input
        type="number"
        data-trigger-value
        min={face ? 1 : undefined}
        max={face ? 100 : undefined}
        step={face ? 1 : undefined}
        value={condition.value ?? 0}
        oninput={(event) => typeValue(event.currentTarget)}
        onchange={(event) => {
          // A face left blank shows the face it still holds.
          if (face && event.currentTarget.value.trim() === '') {
            event.currentTarget.value = String(condition.value ?? 1);
          }
        }}
      />
    </Field>
  {/if}
</div>
