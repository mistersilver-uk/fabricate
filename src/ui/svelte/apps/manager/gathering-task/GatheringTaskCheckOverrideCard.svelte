<!--
  A Routed or Simple gathering task's difficulty card ("Task DC"). One field, picked by the check's
  evaluation: `dcOverride` under a fixed target, `adjustmentOverride` under a
  character value, `successesOverride` under a count; null reads the task's difficulty tier, else
  the system's. Above it, the tier select (`GatheringTaskCheckTier`) while the check has tiers or
  the task names one, except under fixed bands. While the select is offered, a Difficulty source
  switch chooses between the tier and the task's own value: the tier clears the field and keeps the
  number in this card, and Override writes the kept number, else the value the tier gives. Opening
  the card, or choosing the source already chosen, writes nothing, and the switch never touches
  `checkTierId`. The switch and the select or stepper share one wrapping row, with the help beneath.
  A dormant field is kept and named by its own notice. Under one DC for every attempt, or fixed
  bands, the check reads no override or tier, and a callout above the switch says so; both stay
  editable. Writes through `onUpdateTask`.
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import Caption from '../../../components/Caption.svelte';
  import Field from '../../../components/Field.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import {
    gatheringBaseDc,
    gatheringRequiredCount,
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
  import { TASK_CHECK_TIER_TARGET, drawsTaskTierSelect } from './gatheringTaskReadiness.js';

  let {
    text,
    task,
    checkConfig = null,
    // Whether the system routes on its check, whose relative tiers are offsets from this DC.
    routed = false,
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
  const tierHintId = `${instanceId}-task-check-tier-hint`;
  const tierMissingId = `${instanceId}-task-check-tier-missing`;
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
  const subject = $derived(taskDifficultySubject(checkEvaluation));
  const relativeTiers = $derived(routed && checkConfig?.type !== 'fixed' && subject === 'dc');
  const hint = $derived.by(() => {
    if (ignoredNote) {
      return text(
        'FABRICATE.Admin.Manager.Gathering.TaskOverrideIgnoredHint',
        'Used when the system reads each task’s own difficulty.'
      );
    }
    if (!relativeTiers) return overrideCopy.hint;
    return text(
      'FABRICATE.Admin.Manager.Gathering.TaskDcRelativeHint',
      'This system’s check uses relative outcome tiers, so every tier is an offset from this task’s DC.'
    );
  });

  // The task's own value the check reads, and so the source the switch shows.
  const ownValue = $derived(task?.[overrideField] ?? null);
  const source = $derived(ownValue == null ? 'tier' : 'override');
  // The last own value of each field, kept while the tier is read so Override can bring it back.
  let remembered = $state({});
  function seedValue() {
    const kept = remembered[overrideField];
    if (kept != null) return kept;
    const tier = gatheringTaskTier(checkConfig, task);
    if (overrideField === 'successesOverride') {
      return tier?.successes ?? gatheringRequiredCount(checkConfig, task);
    }
    if (overrideField === 'adjustmentOverride') {
      return tier?.adjustment ?? (overrideKind === 'multiply' ? 1 : 0);
    }
    return gatheringBaseDc(checkConfig, task);
  }
  function chooseSource(next) {
    if (next === 'tier') {
      remembered = { ...remembered, [overrideField]: ownValue };
      onUpdateTask({ [overrideField]: null });
      return;
    }
    onUpdateTask({ [overrideField]: seedValue() });
  }
  const sourceLabel = $derived(
    text('FABRICATE.Admin.Manager.Gathering.TaskDcSource', 'Difficulty source')
  );
  // The Validation row's View lands on the switch while the select it names is hidden.
  const sourceOptions = $derived([
    {
      value: 'tier',
      icon: 'fas fa-layer-group',
      label: text('FABRICATE.Admin.Manager.Gathering.TaskDcSourceTier', 'From a difficulty tier'),
    },
    {
      value: 'override',
      icon: 'fas fa-pen',
      label: text('FABRICATE.Admin.Manager.Gathering.TaskDcSourceOverride', 'Override'),
      validationTarget: source === 'override' ? TASK_CHECK_TIER_TARGET : undefined,
    },
  ]);
  const overrideHint = $derived(
    text(
      'FABRICATE.Admin.Manager.Gathering.TaskDcOverrideFixed',
      'This task uses its own DC and ignores the difficulty tier.'
    )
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
  {#snippet tierPart(part)}
    <GatheringTaskCheckTier
      {text}
      {task}
      {checkConfig}
      {overrideField}
      {subject}
      {part}
      hintId={tierHintId}
      missingId={tierMissingId}
      ignoredNoteId={ignoredNote ? ignoredNoteId : ''}
      {onUpdateTask}
    />
  {/snippet}
  <!-- One wrapping row: the source switch, then the tier select or the task's own value. -->
  <div class="manager-task-dc-row" data-gathering-task-dc-controls>
    {#if offersTiers}
      <Field as="div" class="manager-task-dc-source">
        <span>{sourceLabel}</span>
        <SegmentedControl
          density="field"
          options={sourceOptions}
          value={source}
          ariaLabel={sourceLabel}
          optionDataAttr="data-gathering-task-dc-source"
          onChange={chooseSource}
        />
      </Field>
    {/if}
    {#if offersTiers && source === 'tier'}
      {@render tierPart('select')}
    {:else}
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
    {/if}
  </div>
  {#if offersTiers && source === 'tier'}
    {@render tierPart('hint')}
  {:else if offersTiers && !ignoredNote}
    <Caption text={overrideHint} data-gathering-task-dc-override-hint />
  {/if}
  {#if offersTiers}
    {@render tierPart('notice')}
  {/if}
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
    flex: 0 1 160px;
    max-width: 160px;
  }

  /* The switch and the select or stepper share one row, bottoms aligned, and wrap when narrow. */
  .manager-task-dc-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--fab-space-3);
  }

  /* The two-option switch hugs its labels, as the approved card draws it, rather than spanning. */
  :global(.fabricate-field.manager-task-dc-source) {
    flex: 0 0 auto;
  }

  .manager-task-dc-invalid {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    color: var(--fab-danger-text);
  }
</style>
