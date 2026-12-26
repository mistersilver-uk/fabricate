<!--
  The gathering task's Duration card: the five world-time units on the shared `DurationField`, a
  head chip reading the duration as players wait it, and Clear duration. Every mode draws it, and
  the system's Time requirements switch does not gate it, because the engine reads every task's
  duration. A stored value the engine reads differently (`readTaskDuration` not `exact`) is told
  in a warning and left as stored until the GM edits it. Writes go through `durationPatch`, so a
  change that means the value at mount writes that value back. The parent keys this card by task.
-->
<script>
  import { tick, untrack } from 'svelte';

  import { fill } from '../../../../../utils/fillPlaceholders.js';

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

  const uid = $props.id();
  const oddId = `${uid}-odd`;
  let units = $state(null);

  /** The warning, one whole message: what was stored, what players meet, what an edit rewrites. */
  const oddNotice = $derived.by(() => {
    if (reading.exact) return '';
    const details = oddDurationDetails(stored, reading);
    if (reading.invalid) {
      return fill(
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.OddUnusable',
          'This duration was stored outside the editor: {details}. Players cannot start this task until it is fixed. Changing a unit here rewrites it as whole minutes, hours, days, months and years.'
        ),
        { details }
      );
    }
    if (!reading.effective) {
      return fill(
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.OddNoWait',
          'This duration was stored outside the editor: {details}. Players do not wait: the task is immediate. Changing a unit here rewrites it as whole minutes, hours, days, months and years.'
        ),
        { details }
      );
    }
    return fill(
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.OddWait',
        'This duration was stored outside the editor: {details}. Players wait {effective}. Changing a unit here rewrites it as whole minutes, hours, days, months and years.'
      ),
      { details, effective: reading.label }
    );
  });

  function write(next) {
    onUpdateTask({ timeRequirement: durationPatch(next, initial) });
  }

  // Clear takes nothing focusable away, so focus lands on the first unit, as a Validation View does.
  async function clear() {
    write(null);
    await tick();
    units?.querySelector(`[data-validation-target="${TASK_DURATION_TARGET}"]`)?.focus();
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
    <Chip
      tone={reading.invalid ? 'warning' : ''}
      icon={reading.invalid ? 'fas fa-triangle-exclamation' : 'fa-solid fa-clock'}
      ariaLabel={fill(
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard.ChipName',
          'Duration: {duration}'
        ),
        { duration: reading.label }
      )}
      data-gathering-task-duration-summary
    >
      {reading.label}
    </Chip>
  {/snippet}
  {#if oddNotice}
    <Callout id={oddId} tone="warning" text={oddNotice} data-gathering-task-duration-odd="" />
  {/if}
  <!-- The units' named group, described by the warning while there is one. -->
  <div
    bind:this={units}
    role="group"
    aria-label={title}
    aria-describedby={oddNotice ? oddId : undefined}
    data-gathering-task-duration-units
  >
    <DurationField
      value={stored}
      showLabel={false}
      validationTarget={TASK_DURATION_TARGET}
      onChange={write}
    />
  </div>
  <div class="manager-task-duration-actions">
    <Button
      icon="fas fa-eraser"
      disabled={stored === null}
      data-gathering-task-duration-clear
      onclick={clear}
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
