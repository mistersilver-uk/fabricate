<!--
  A gathering task's difficulty tier: one select over the check's named tiers that stores
  `checkTierId`, the default row clearing it. A stored id the check no longer holds stays selected
  as a deleted tier, with a warning while the check would read it. The hint says whether the tier
  or the task's own override is read. Under one DC for every attempt it stays editable, and the
  card's notice, `ignoredNoteId`, describes it instead.

  Props: `text`, `task`, `checkConfig` (the mode's check), `overrideField` (the override the
  check reads), `ignoredNoteId` (the card's notice while the check reads no task difficulty),
  `onUpdateTask(patch)`.
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import Select from '../../../components/Select.svelte';
  import { gatheringTaskTierMissing } from '../../../../../systems/gatheringCheckTarget.js';
  import { buildCheckTierOptions } from '../recipe/recipeOverviewSelectOptions.js';
  import { TASK_CHECK_TIER_TARGET } from './gatheringTaskReadiness.js';

  let {
    text,
    task,
    checkConfig = null,
    overrideField,
    ignoredNoteId = '',
    onUpdateTask = () => {},
  } = $props();

  const tiers = $derived(Array.isArray(checkConfig?.tiers) ? checkConfig.tiers : []);
  const missing = $derived(gatheringTaskTierMissing(checkConfig, task));
  const deleted = $derived(
    Boolean(task?.checkTierId) && !tiers.some((tier) => tier?.id === task.checkTierId)
  );
  const options = $derived([
    ...buildCheckTierOptions(tiers, text, checkConfig?.evaluation, { dotted: true }),
    ...(deleted
      ? [
          {
            value: task.checkTierId,
            label: text('FABRICATE.Admin.Manager.Gathering.TaskCheckTierDeleted', 'Deleted tier'),
          },
        ]
      : []),
  ]);
  const fieldState = $derived.by(() => {
    if (ignoredNoteId) return 'ignored';
    if (missing) return 'missing';
    return task?.checkTierId ? 'chosen' : 'none';
  });
  const hint = $derived.by(() => {
    if (!task?.checkTierId || deleted || ignoredNoteId) return '';
    return task?.[overrideField] == null
      ? text(
          'FABRICATE.Admin.Manager.Gathering.TaskCheckTierTracks',
          'Tracks the named difficulty tier, so retuning the check retunes this task.'
        )
      : text(
          'FABRICATE.Admin.Manager.Gathering.TaskCheckTierOverridden',
          'This task’s own override is read instead of its tier.'
        );
  });
</script>

<Select
  label={text('FABRICATE.Admin.Manager.Gathering.TaskCheckTier', 'Difficulty tier')}
  value={task?.checkTierId || ''}
  {options}
  {hint}
  ariaDescribedBy={ignoredNoteId}
  fill
  validationTarget={TASK_CHECK_TIER_TARGET}
  triggerProps={{ 'data-gathering-task-check-tier': task?.checkTierId || '' }}
  data-gathering-task-check-tier-field={fieldState}
  onChange={(next) => onUpdateTask({ checkTierId: next || null })}
/>
{#if missing}
  <Callout
    tone="warning"
    icon="fas fa-triangle-exclamation"
    text={text(
      'FABRICATE.Admin.Manager.Gathering.TaskCheckTierMissing',
      'This tier was deleted, so the check no longer reads it. Choose another tier.'
    )}
    data-gathering-task-check-tier-missing
  />
{/if}
