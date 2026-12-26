<!-- Svelte 5 runes mode -->
<!--
  A d100 trigger's outcome step: no change, a shift to every drop chance, or a forced failure.
  A shift is points added to each drop rule's chance; a rule at 0% stays at 0%, and the failure
  rule still reads the face as rolled. The shift is kept only beside no forced outcome.

  Props: `trigger` and `change(next)` from the `RuleRow` step.
-->
<script>
  import Field from '../../../../components/Field.svelte';
  import SegmentedControl from '../../../../components/SegmentedControl.svelte';
  import Stepper from '../../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../../components/stepperLabels.js';
  import { localizeOr } from '../../../../util/localizeOr.js';

  let { trigger, change } = $props();

  const DEFAULT_SHIFT = 10;

  const options = $derived([
    {
      value: 'none',
      variant: 'neutral',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.D100None'),
    },
    {
      value: 'shift',
      variant: 'success',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.D100Shift'),
    },
    {
      value: 'failure',
      variant: 'danger',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.D100Failure'),
    },
  ]);
  const shift = $derived(Number.isInteger(trigger.dropChanceShift) ? trigger.dropChanceShift : 0);
  const mode = $derived.by(() => {
    if (trigger.outcome === 'failure') return 'failure';
    return shift === 0 ? 'none' : 'shift';
  });
  const pointsLabel = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.ShiftPoints')
  );
  const adjuncts = $derived(stepperLabels(pointsLabel));

  function without() {
    const { dropChanceShift: _shift, ...rest } = trigger;
    return rest;
  }

  function choose(next) {
    if (next === 'failure') change({ ...without(), outcome: 'failure' });
    else if (next === 'shift')
      change({ ...without(), outcome: 'none', dropChanceShift: DEFAULT_SHIFT });
    else change({ ...without(), outcome: 'none' });
  }

  // A shift of 0 is no shift, so it reads as No change.
  function setShift(value) {
    const whole = Math.max(-100, Math.min(100, Math.trunc(Number(value))));
    if (!Number.isFinite(whole) || whole === 0) change({ ...without(), outcome: 'none' });
    else change({ ...without(), outcome: 'none', dropChanceShift: whole });
  }
</script>

<div class="manager-checks-trigger-effect-row" data-gathering-d100-outcome>
  <Field as="div" class="manager-checks-trigger-outcome">
    <span>{localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.D100Outcome')}</span>
    <SegmentedControl
      density="field"
      {options}
      value={mode}
      groupName={`d100-outcome-${trigger.id}`}
      ariaLabel={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.D100Outcome')}
      optionDataAttr="data-trigger-outcome"
      onChange={choose}
    />
  </Field>
  {#if mode === 'shift'}
    <Field as="div" class="manager-checks-trigger-world-field">
      <span>{pointsLabel}</span>
      <Stepper
        value={shift}
        min={-100}
        max={100}
        format="signed"
        ariaLabel={pointsLabel}
        decrementLabel={adjuncts.decrementLabel}
        incrementLabel={adjuncts.incrementLabel}
        inputProps={{ 'data-gathering-trigger-shift': '' }}
        onChange={setShift}
      />
    </Field>
  {/if}
</div>
{#if mode === 'shift'}
  <p class="manager-muted manager-checks-trigger-hint" data-gathering-trigger-shift-note>
    {localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.ShiftHelp')}
  </p>
{/if}
