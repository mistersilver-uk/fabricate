<!--
  A gathering task's difficulty tier: one select over the check's named tiers that stores
  `checkTierId`, the default row clearing it. A stored id the check no longer holds stays selected
  as a deleted tier, marked invalid and described by a warning while the check would read it; the
  warning says what the task reads in its place. The hint says whether the tier or the task's own
  value is read. Under one DC for every attempt it stays editable, and the card's notice,
  `ignoredNoteId`, describes it instead.

  Props: `text`, `task`, `checkConfig` (the mode's check), `overrideField` (the task's own value
  the check reads), `subject` (that value's word: dc, target, adjustment or successes),
  `ignoredNoteId` (the card's notice while the check reads no task difficulty),
  `onUpdateTask(patch)`.
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import Select from '../../../components/Select.svelte';
  import { gatheringTaskTierMissing } from '../../../../../systems/gatheringCheckTarget.js';
  import { deletedTierNotice, taskOwnReadHint } from '../component/taskOverrideCopy.js';
  import { buildCheckTierOptions } from '../recipe/recipeOverviewSelectOptions.js';
  import { TASK_CHECK_TIER_TARGET } from './gatheringTaskReadiness.js';

  let {
    text,
    task,
    checkConfig = null,
    overrideField,
    subject = 'dc',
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
  const own = $derived(task?.[overrideField] != null);
  const hint = $derived.by(() => {
    if (!task?.checkTierId || ignoredNoteId) return '';
    if (own) return taskOwnReadHint(subject, text);
    return deleted
      ? ''
      : text(
          'FABRICATE.Admin.Manager.Gathering.TaskCheckTierTracks',
          'Tracks the named difficulty tier, so retuning the check retunes this task.'
        );
  });
  const instanceId = $props.id();
  const missingId = `${instanceId}-task-check-tier-missing`;
</script>

<Select
  label={text('FABRICATE.Admin.Manager.Gathering.TaskCheckTier', 'Difficulty tier')}
  value={task?.checkTierId || ''}
  {options}
  {hint}
  ariaDescribedBy={ignoredNoteId || (missing ? missingId : '')}
  invalid={missing}
  fill
  validationTarget={TASK_CHECK_TIER_TARGET}
  triggerProps={{ 'data-gathering-task-check-tier': task?.checkTierId || '' }}
  data-gathering-task-check-tier-field={fieldState}
  onChange={(next) => onUpdateTask({ checkTierId: next || null })}
/>
{#if missing}
  <Callout
    id={missingId}
    tone="warning"
    icon="fas fa-triangle-exclamation"
    text={deletedTierNotice(subject, own, text)}
    data-gathering-task-check-tier-missing
  />
{/if}
