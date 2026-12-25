<!--
  A Routed or Simple gathering task's difficulty card ("Task DC"). One field, picked by the check's
  evaluation: `dcOverride` under a fixed target, `adjustmentOverride` under a
  character value, `successesOverride` under a count; null reads the task's difficulty tier, else
  the system's. Above it, the tier select (`GatheringTaskCheckTier`) while the check has tiers or
  the task names one, except under fixed bands. A dormant field is kept and named by its own
  notice. Under one DC for every attempt, or fixed bands, the check reads no override or tier, and
  a callout says so; both stay editable. Writes through `onUpdateTask`.
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import Field from '../../../components/Field.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import {
    gatheringTaskDifficulty,
    gatheringTaskTier,
    readDcScope,
  } from '../../../../../systems/gatheringCheckTarget.js';
  import { normalizeCheckEvaluation } from '../../../../../systems/normalize/checkEvaluation.js';
  import {
    MULTIPLIER_STOPS,
    formatCheckAdjustment,
    parseCheckAdjustment,
  } from '../checks/checkAdjustmentLabel.js';
  import OverridePlayerSees from '../component/OverridePlayerSees.svelte';
  import { checkOverrideField, overrideInvalidForKind } from '../component/overridePlayerSees.js';
  import {
    taskDifficultySubject,
    taskKeptNotices,
    taskOverrideCopy,
  } from '../component/taskOverrideCopy.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import GatheringTaskCheckTier from './GatheringTaskCheckTier.svelte';
  import { drawsTaskTierSelect } from './gatheringTaskReadiness.js';

  let {
    text,
    task,
    checkConfig = null,
    previewActors = [],
    resolvePreviewCharacter = () => null,
    onUpdateTask = () => {},
  } = $props();

  const instanceId = $props.id();
  const checkEvaluation = $derived(normalizeCheckEvaluation(checkConfig?.evaluation));
  const overrideField = $derived(checkOverrideField(checkEvaluation));
  const overrideAttribute = $derived(overrideField === 'adjustmentOverride');
  const overrideKind = $derived(checkEvaluation.target.adjustmentKind);
  const dcOverrideValue = $derived(task?.dcOverride ?? null);
  const adjustmentOverrideValue = $derived(task?.adjustmentOverride ?? null);
  const successesOverrideValue = $derived(task?.successesOverride ?? null);
  // A kind switch can leave a kept override invalid with no re-typing to catch it.
  const overrideInvalid = $derived(
    overrideInvalidForKind({
      attribute: overrideAttribute,
      kind: overrideKind,
      adjustmentOverride: adjustmentOverrideValue,
    })
  );
  const overrideInvalidId = `${instanceId}-task-override-invalid`;
  const ignoredNoteId = `${instanceId}-task-override-ignored`;
  function updateDcOverride(value) {
    if (value === null || value === undefined) {
      onUpdateTask({ dcOverride: null });
      return;
    }
    const next = Number(value);
    onUpdateTask({ dcOverride: Number.isFinite(next) ? Math.trunc(next) : null });
  }
  // Never truncated: a multiplier such as ×0.7 is exact.
  function updateAdjustmentOverride(value) {
    onUpdateTask({ adjustmentOverride: Number.isFinite(value) ? value : null });
  }
  function updateSuccessesOverride(value) {
    onUpdateTask({ successesOverride: Number.isFinite(value) ? Math.trunc(value) : null });
  }
  // Why the check reads no override of this task, if it reads none; the stored value is kept.
  const ignoredBy = $derived.by(() => {
    if (checkConfig?.type === 'fixed') return 'fixed';
    return readDcScope(checkConfig) === 'system' ? 'system' : null;
  });
  const ignoredNote = $derived(
    {
      fixed: text(
        'FABRICATE.Admin.Manager.Gathering.TaskOverrideIgnoredFixed',
        'This check routes on fixed roll bands, so it ignores this task’s own difficulty. It stays stored on the task.'
      ),
      system: text(
        'FABRICATE.Admin.Manager.Gathering.TaskOverrideIgnoredSystem',
        'This check uses one DC for every attempt, so it ignores this task’s own difficulty. It stays stored on the task.'
      ),
    }[ignoredBy] ?? ''
  );
  const read = $derived(gatheringTaskDifficulty(checkConfig, task));
  // An unset field reads the task's tier where the check reads one, else the system's number.
  const placeholder = $derived(
    gatheringTaskTier(checkConfig, task)
      ? text('FABRICATE.Admin.Manager.Gathering.TaskOverridePlaceholderTier', 'Tier default')
      : text('FABRICATE.Admin.Manager.Gathering.TaskDcOverridePlaceholder', 'System default')
  );
  // The one predicate the Validation tab's tier row also reads, so a row never points at nothing.
  const offersTiers = $derived(drawsTaskTierSelect(checkConfig, task));
  const formatOverride = (value) => formatCheckAdjustment(overrideKind, value);
  const parseOverride = (value) => parseCheckAdjustment(overrideKind, value);
  const overrideCopy = $derived(
    taskOverrideCopy(checkEvaluation, checkConfig?.thresholdMode, text, { tiered: offersTiers })
  );
  const keptOverrideNotices = $derived(
    taskKeptNotices({ evaluation: checkEvaluation, task }, text)
  );
  // The stepper is described by the notice while the check ignores it, and by an invalid kind.
  const describedBy = $derived(
    [ignoredNote && ignoredNoteId, overrideInvalid && overrideInvalidId]
      .filter(Boolean)
      .join(' ') || undefined
  );
  const hint = $derived(
    ignoredNote
      ? text(
          'FABRICATE.Admin.Manager.Gathering.TaskOverrideIgnoredHint',
          'Used when the system reads each task’s own difficulty.'
        )
      : overrideCopy.hint
  );
</script>

<GatheringTaskCard
  class="manager-task-dc-card"
  title={overrideCopy.title}
  {hint}
  data-gathering-task-dc
  data-gathering-task-override-field={overrideField}
  data-gathering-task-override-ignored={ignoredBy ?? undefined}
>
  {#if ignoredNote}
    <Callout id={ignoredNoteId} text={ignoredNote} data-gathering-task-override-ignored-note />
  {/if}
  {#if offersTiers}
    <GatheringTaskCheckTier
      {text}
      {task}
      {checkConfig}
      {overrideField}
      subject={taskDifficultySubject(checkEvaluation)}
      ignoredNoteId={ignoredNote ? ignoredNoteId : ''}
      {onUpdateTask}
    />
  {/if}
  <div class="manager-task-dc-row">
    <!-- `<div>`, not `<label>`: see the NAMING contract in `Stepper.svelte`. -->
    <Field as="div" class="manager-task-dc-field">
      <span>{overrideCopy.label}</span>
      {#if overrideField === 'successesOverride'}
        <!-- An integer 0–20, the range the normalizer keeps; no presets. -->
        <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskEditView -->
        <Stepper
          value={successesOverrideValue}
          allowUnset
          step={1}
          min={0}
          max={20}
          fill
          density="comfortable"
          {placeholder}
          {...stepperLabels(overrideCopy.label)}
          inputProps={{
            'data-gathering-task-successes-override': '',
            'aria-describedby': describedBy,
          }}
          onChange={(next) => updateSuccessesOverride(next)}
        />
      {:else if overrideAttribute}
        <!-- Keyed by kind, so a switch re-reads the kept value through the other formatter. -->
        {#key overrideKind}
          <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskEditView -->
          <Stepper
            value={adjustmentOverrideValue}
            allowUnset
            fill
            density="comfortable"
            formatValue={formatOverride}
            parseValue={parseOverride}
            stops={overrideKind === 'multiply' ? MULTIPLIER_STOPS : []}
            {placeholder}
            {...stepperLabels(overrideCopy.label)}
            inputProps={{
              'data-gathering-task-adjustment-override': '',
              'aria-invalid': overrideInvalid ? 'true' : undefined,
              'aria-describedby': describedBy,
            }}
            onChange={(next) => updateAdjustmentOverride(next)}
          />
        {/key}
      {:else}
        <!-- `min={0}`: a DC below zero is not a DC, and an unset field steps from `min ?? 0`, so
             one `−` on the blank field would commit -1. `fill` takes its width from the
             `.manager-task-dc-field` cap below. -->
        <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskEditView -->
        <Stepper
          value={dcOverrideValue}
          allowUnset
          step={1}
          min={0}
          fill
          density="comfortable"
          {placeholder}
          {...stepperLabels(overrideCopy.label)}
          inputProps={{ 'data-gathering-task-dc-override': '', 'aria-describedby': describedBy }}
          onChange={(next) => updateDcOverride(next)}
        />
      {/if}
    </Field>
  </div>
  {#if overrideInvalid}
    <p
      class="manager-muted manager-task-dc-invalid"
      id={overrideInvalidId}
      data-gathering-task-override-invalid
    >
      <i class="fas fa-circle-exclamation" aria-hidden="true"></i>
      {text(
        'FABRICATE.Admin.Manager.Gathering.TaskOverrideInvalidForKind',
        'This adjustment does not suit its kind: an added adjustment must be a finite number and a multiplier must be above zero.'
      )}
    </p>
  {/if}
  {#each keptOverrideNotices as notice (notice)}
    <Callout text={notice} data-gathering-task-override-kept />
  {/each}
  <OverridePlayerSees
    subject={task?.name || ''}
    evaluation={checkEvaluation}
    thresholdMode={checkConfig?.thresholdMode}
    type={checkConfig?.type ?? null}
    dcOverride={read.dcOverride}
    adjustmentOverride={read.adjustmentOverride}
    successesOverride={read.successesOverride}
    anchorDc={Number(checkConfig?.dc ?? 15)}
    actors={previewActors}
    resolveCharacter={resolvePreviewCharacter}
  />
</GatheringTaskCard>

<style>
  /* A CAP rather than dropping `fill`: nothing above the lone field gives it a width, so a filled
     stepper spanned the whole card, and an unfilled one is stretched to the same box. 160px is the
     width `fill` was measured against. `:global()` chained with `.fabricate-field`, because the
     class sits on a `<Field>`, keeps the (0,2,0) the scoped form had. */
  :global(.fabricate-field.manager-task-dc-field) {
    max-width: 160px;
  }

  .manager-task-dc-invalid {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    color: var(--fab-danger-text);
  }
</style>
