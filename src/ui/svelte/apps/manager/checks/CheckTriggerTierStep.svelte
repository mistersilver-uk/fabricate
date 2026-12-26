<!-- Svelte 5 runes mode -->
<!--
  One routed trigger's tier step: stay, step up or down, or move to a named tier. The operand slot
  keeps one pinned width whichever mode is chosen, so a mode swap never moves a control.

  Props: `trigger`, `change(next)` from the `RuleRow` step, `outcomeOptions` (the active tiers) and
  `unnamedTier`.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import Select from '../../../components/Select.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { tierStepTargetOptions } from './checksSelectOptions.js';

  let { trigger, change, outcomeOptions = [], unnamedTier = '' } = $props();

  // The tier-step effect's four modes, for routed checks only.
  const TIER_STEP_MODES = [
    {
      value: 'none',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepModeNone', 'No step'),
    },
    {
      value: 'up',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepModeUp', 'Step up'),
    },
    {
      value: 'down',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepModeDown', 'Step down'),
    },
    {
      value: 'target',
      label: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Breakage.TierStepModeTarget',
        'Target tier'
      ),
    },
  ];

  const tierStepLabel = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStep', 'Tier step')
  );
  const tierStepModeLabel = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepMode', 'Tier step mode')
  );

  // The tier-step operand's only name is "Steps up"/"Steps down", so the shared adjuncts
  // parametrized with it read as "Decrease Steps up"; they take the ROW's label instead, and
  // only `ariaLabel` is overridden after the spread.
  const tierStepAdjunctLabels = $derived(stepperLabels(tierStepLabel));
  const tierStepLegend = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepLegend', 'And the tier moves')
  );
  const tierStepAmountLabel = $derived(
    localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepAmount', 'By how many')
  );

  // The trigger's tierStep effect, read defensively because an older trigger may carry none,
  // and FLAT, so switching mode never destroys the other mode's operand.
  function tierStepFor(trigger) {
    const source =
      trigger?.tierStep && typeof trigger.tierStep === 'object' ? trigger.tierStep : {};
    const steps = Number(source.steps);
    const tierId = typeof source.tierId === 'string' ? source.tierId.trim() : '';
    return {
      mode: ['none', 'target', 'up', 'down'].includes(source.mode) ? source.mode : 'none',
      steps: Number.isFinite(steps) ? Math.max(1, Math.trunc(steps)) : 1,
      tierId: tierId || null,
    };
  }

  function withTierStep(trigger, patch) {
    return { ...trigger, tierStep: { ...tierStepFor(trigger), ...patch } };
  }

  // A target naming no tier on the ACTIVE list, reachable by ordinary authoring: the
  // relative↔fixed switch dangles every `tierId` at once.
  function isDanglingTarget(step) {
    return Boolean(step.tierId) && !outcomeOptions.some((option) => option.id === step.tierId);
  }

  const step = $derived(tierStepFor(trigger));
  const dangling = $derived(isDanglingTarget(step));
</script>

<div class="manager-checks-trigger-effect-row" data-trigger-tier-step>
  <Field as="div" class="manager-checks-trigger-step-mode">
    <span>{tierStepLegend}</span>
    <SegmentedControl
      density="field"
      options={TIER_STEP_MODES}
      value={step.mode}
      groupName={`tierstep-${trigger.id}`}
      ariaLabel={tierStepModeLabel}
      optionDataAttr="data-trigger-tier-step-mode"
      onChange={(mode) => change(withTierStep(trigger, { mode }))}
    />
  </Field>

  <!-- The operand slot is ALWAYS present at one pinned width and only its contents swap, so
       changing mode never moves the control out from under the pointer. -->
  <Field as="div" class="manager-checks-trigger-step-operand">
    <span>{tierStepAmountLabel}</span>
    {#if step.mode === 'up' || step.mode === 'down'}
      <!-- `fill` is what keeps the canonical no-movement guarantee
           (`openspec/specs/ui-system-studio/spec.md`, "a stable operand slot at one pinned
           width"): the slot stays pinned and the primitive stretches into it, so a mode swap
           leaves POSITION and WIDTH unchanged, not height — this fill draws the primitive's 38px,
           as does the inert placeholder, against the target `Select`'s 30px `inline` rung; the row's
           own `align-items: flex-end` is what keeps their bottoms level.
           `data-trigger-tier-step-steps` rides `inputProps` onto the real `<input>`, and
           `Math.trunc` stays: `Stepper` clamps but does not truncate. -->
      <Stepper
        fill
        value={step.steps}
        min={1}
        decrementLabel={tierStepAdjunctLabels.decrementLabel}
        incrementLabel={tierStepAdjunctLabels.incrementLabel}
        ariaLabel={step.mode === 'up'
          ? localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepStepsUp', 'Steps up')
          : localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepStepsDown', 'Steps down')}
        inputProps={{ 'data-trigger-tier-step-steps': '' }}
        onChange={(next) => change(withTierStep(trigger, { steps: Math.max(1, Math.trunc(next)) }))}
      />
    {:else if step.mode === 'target' && outcomeOptions.length > 0}
      <!-- `placeholder` is what makes "nothing chosen" read as nothing chosen: a null `tierId`
           must never display a tier the check has not persisted. Its own `ariaLabel`, the slot
           caption naming the amount for whichever operand the mode renders. -->
      <Select
        size="inline"
        value={step.tierId ?? ''}
        options={tierStepTargetOptions({
          outcomeOptions,
          danglingTierId: dangling ? step.tierId : null,
          unnamedLabel: unnamedTier,
          missingLabel: localizeOr(
            'FABRICATE.Admin.Manager.Checks.Breakage.TierStepMissingTier',
            'Missing tier'
          ),
        })}
        placeholder={localizeOr(
          'FABRICATE.Admin.Manager.Checks.Breakage.TierStepChoose',
          'Choose a tier…'
        )}
        invalid={dangling}
        ariaLabel={localizeOr('FABRICATE.Admin.Manager.Checks.Breakage.TierStepTier', 'Tier')}
        triggerProps={{ 'data-trigger-tier-step-target': '' }}
        onChange={(next) => change(withTierStep(trigger, { tierId: next || null }))}
      />
    {:else}
      <input type="text" value="" disabled aria-hidden="true" tabindex="-1" />
    {/if}
  </Field>

  {#if step.mode === 'target' && outcomeOptions.length === 0}
    <!-- Its own hook, distinct from the outcomeTier condition's: a trigger that is both
         outcomeTier-conditioned and target-stepping on a tier-less check would otherwise carry
         two identically-hooked nodes in one card. -->
    <p class="manager-muted manager-checks-trigger-step-hint" data-trigger-step-no-tiers>
      {localizeOr(
        'FABRICATE.Admin.Manager.Checks.Breakage.TierStepNoTiers',
        'Add named outcome tiers to step to one.'
      )}
    </p>
  {/if}
</div>
