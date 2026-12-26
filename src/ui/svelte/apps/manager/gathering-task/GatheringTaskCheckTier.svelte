<!--
  A gathering task's difficulty tier: one select over the check's named tiers that stores
  `checkTierId`, the default row clearing it. A stored id the check no longer holds stays selected
  as a deleted tier, marked invalid and described by a warning while the check would read it; the
  warning says what the task reads in its place. The hint says a chosen tier is tracked. Under one DC for every attempt it stays editable, and the card's notice,
  `ignoredNoteId`, describes it instead.

  Props: `text`, `task`, `checkConfig` (the mode's check), `overrideField` (the task's own value
  the check reads), `subject` (that value's word: dc, target, adjustment or successes),
  `ignoredNoteId` (the card's notice while the check reads no task difficulty), `part` (`select`
  in the card's control row, `hint` and `notice` beneath it), `hintId` and `missingId` (the ids the
  select is described by, shared across the parts), `onUpdateTask(patch)`.
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import Caption from '../../../components/Caption.svelte';
  import Select from '../../../components/Select.svelte';
  import { gatheringTaskTierMissing } from '../../../../../systems/gatheringCheckTarget.js';
  import { deletedTierNotice } from '../component/taskOverrideCopy.js';
  import { buildCheckTierOptions } from '../recipe/recipeOverviewSelectOptions.js';
  import { TASK_CHECK_TIER_TARGET } from './gatheringTaskReadiness.js';

  let {
    text,
    task,
    checkConfig = null,
    overrideField,
    subject = 'dc',
    ignoredNoteId = '',
    part = 'select',
    hintId = '',
    missingId = '',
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
  const own = $derived(task?.[overrideField] != null);
  const hint = $derived.by(() => {
    if (!task?.checkTierId || ignoredNoteId) return '';
    return deleted
      ? ''
      : text(
          'FABRICATE.Admin.Manager.Gathering.TaskCheckTierTracks',
          'Follows this difficulty tier. If the tier changes, so does this task.'
        );
  });
  const describedBy = $derived(
    ignoredNoteId || [missing && missingId, hint && hintId].filter(Boolean).join(' ')
  );
</script>

{#if part === 'select'}
  <div class="manager-task-dc-tier">
    <Select
      label={text('FABRICATE.Admin.Manager.Gathering.TaskCheckTier', 'Difficulty tier')}
      value={task?.checkTierId || ''}
      {options}
      ariaDescribedBy={describedBy}
      invalid={missing}
      fill
      validationTarget={TASK_CHECK_TIER_TARGET}
      triggerProps={{ 'data-gathering-task-check-tier': task?.checkTierId || '' }}
      data-gathering-task-check-tier-field={fieldState}
      onChange={(next) => onUpdateTask({ checkTierId: next || null })}
    />
  </div>
{:else if part === 'hint' && hint}
  <Caption id={hintId} text={hint} data-gathering-task-check-tier-hint />
{:else if part === 'notice' && missing}
  <Callout
    id={missingId}
    tone="warning"
    icon="fas fa-triangle-exclamation"
    text={deletedTierNotice(subject, own, text)}
    data-gathering-task-check-tier-missing
  />
{/if}

<style>
  /* The tier select's slot in the card's control row: it grows beside the source switch. */
  .manager-task-dc-tier {
    flex: 1 1 220px;
    max-width: 360px;
    min-width: 0;
  }
</style>
