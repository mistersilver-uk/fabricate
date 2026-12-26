<!--
  The gathering task's Duration card: the five world-time units on the shared `DurationField`, a
  head chip reading the duration as players wait it, and Clear duration. Every mode draws it, and
  the system's Time requirements switch does not gate it, because the engine reads every task's
  duration. A stored value the engine reads differently (`readTaskDuration` not `exact`) is told
  in a warning and left as stored until the GM edits it. Writes go through `durationPatch`, so a
  change that means the value at mount writes that value back. The parent keys this card by task.
-->
<script>
  import { untrack } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Chip from '../../../components/Chip.svelte';
  import DurationField from '../../../components/DurationField.svelte';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import {
    durationPatch,
    oddDurationDetails,
    readTaskDuration,
  } from './gatheringTaskDurationModel.js';
  import { TASK_DURATION_TARGET } from './gatheringTaskReadiness.js';

  let { text, task, onUpdateTask = () => {} } = $props();

  const initial = untrack(() => task?.timeRequirement ?? null);
  const stored = $derived(task?.timeRequirement ?? null);
  const reading = $derived(readTaskDuration(stored));
  const title = $derived(
    text('FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.Title', 'Duration')
  );

  /** The warning: what was stored, what players meet, and what an edit rewrites. */
  const oddNotice = $derived.by(() => {
    if (reading.exact) return '';
    let wait = text(
      'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.PlayersNoWait',
      'Players do not wait: the task is immediate.'
    );
    if (reading.unusable.length > 0) {
      wait = text(
        'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.PlayersCannotStart',
        'Players cannot start this task until it is fixed.'
      );
    } else if (reading.effective) {
      wait = text(
        'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.PlayersWait',
        'Players wait {effective}.'
      ).replace('{effective}', reading.label);
    }
    return [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.StoredOutside',
        'This duration was stored outside the editor: {details}.'
      ).replace('{details}', oddDurationDetails(stored, reading)),
      wait,
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.Rewrite',
        'Changing a unit here rewrites it as whole minutes, hours, days, months and years.'
      ),
    ].join(' ');
  });

  function write(next) {
    onUpdateTask({ timeRequirement: durationPatch(next, initial) });
  }
</script>

<GatheringTaskCard
  class="manager-task-duration-card"
  {title}
  hint={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.Hint',
    'How long this task takes in world time. Leave it empty for an immediate task.'
  )}
  data-gathering-task-duration=""
>
  {#snippet trailing()}
    <Chip icon="fa-solid fa-clock" data-gathering-task-duration-summary>
      <span>{reading.label}</span>
    </Chip>
  {/snippet}
  {#if oddNotice}
    <Callout tone="warning" text={oddNotice} data-gathering-task-duration-odd="" />
  {/if}
  <DurationField
    value={stored}
    showLabel={false}
    ariaLabel={title}
    validationTarget={TASK_DURATION_TARGET}
    onChange={write}
  />
  <div class="manager-task-duration-actions">
    <Button
      icon="fas fa-eraser"
      disabled={stored === null}
      data-gathering-task-duration-clear
      onclick={() => write(null)}
    >
      {text('FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.Clear', 'Clear duration')}
    </Button>
  </div>
</GatheringTaskCard>

<style>
  /* Layout only: Clear sits at the start of its own line, under the units. */
  .manager-task-duration-actions {
    display: flex;
  }
</style>
