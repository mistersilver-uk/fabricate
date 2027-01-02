<!-- Svelte 5 runes mode -->
<!--
  A clear Progressive task's award steps in the player's task inspector: crafting's `SortableList`
  with `ProgressiveStageRow` stacked in each row, its numbers read as crafting's inline row reads
  them, in the viewer's order, each step's "Reached at" total worked out again after a move. A step
  whose component has no DC says so in a chip; the listing refuses that task. A step whose
  component can fire a complication opens to crafting's "This can go wrong" band,
  `ProgressiveStageBand` in the forecast tense, which rides on the step and so moves with it. A
  task that forbids re-ordering draws no grip and no chevrons, and says the GM set the order; one
  a player may re-order says so under the list, with "Use GM's order", crafting's and salvage's
  shared `ProgressiveOrderNote`, its button below the sentence while the rail is narrow and beside
  it once the column is wide (the stacked layout), as the other two lists draw it, unavailable
  while an Attempt is starting (`busy`) or the steps are already in the GM's order. A discovered
  Progressive task in a blind place sends no steps, so in their place,
  under Requirements, one caption says the place keeps them hidden, and a player who reads
  "Thresholds" on its row knows why none are listed.

  `order` is `createGatheringStepOrder`'s answer, held by the inspector, whose Attempt sends it;
  `task` is the selected task row. `states`, the last attempt's step states by step id, gives each
  step it names the Journal's state chip: Reached, Partial, Skipped or Not reached.
-->
<script>
  import Caption from '../../components/Caption.svelte';
  import Chip from '../../components/Chip.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import SortableList from '../../components/SortableList.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { statusChipTone } from '../../util/statusChipTone.js';
  import { STEP_STATES } from '../journal/gatheringHistoryFacts.js';
  import ProgressiveOrderNote from '../crafting/detail/ProgressiveOrderNote.svelte';
  import ProgressiveStageBand from '../crafting/detail/ProgressiveStageBand.svelte';
  import ProgressiveStageRow, {
    stageLabel,
    stageRowClass,
    stageRowData,
  } from '../crafting/detail/ProgressiveStageRow.svelte';

  let { order, task = null, busy = false, states = null } = $props();

  const taskId = $derived(String(task?.id ?? ''));
  const steps = $derived(order?.steps ?? []);
  const hidden = $derived(
    task?.blind === true && task?.check?.ladder === 'steps' && task?.progressive == null
  );
  const reorderable = $derived(order?.reorderable === true);
  // Below the sentence only while the column is narrow, so the button never spans a wide panel.
  const WIDE_COLUMN_PX = 480;
  let width = $state(0);
  const notePlacement = $derived(width >= WIDE_COLUMN_PX ? 'inline' : 'below');
</script>

{#snippet stateChip(step)}
  {@const reached = states?.[step?.id]}
  {#if reached}
    {@const pill = STEP_STATES[reached.state] ?? STEP_STATES.notReached}
    <span data-gathering-step-state={reached.state}>
      <Chip tone={statusChipTone(pill.tone)} icon={pill.icon} density="row">{reached.label}</Chip>
    </span>
  {/if}
  {#if step?.difficulty == null}
    <Chip tone="warning" density="row" data-gathering-step-no-dc
      >{localize('FABRICATE.App.Gathering.Detail.StepNoDc')}</Chip
    >
  {/if}
{/snippet}

{#if steps.length > 0}
  <section class="gathering-task-steps" data-gathering-award-steps bind:clientWidth={width}>
    <Kicker as="p">{localize('FABRICATE.App.Gathering.Detail.AwardSteps')}</Kicker>
    <p class="gathering-task-steps-hint">
      {localize('FABRICATE.App.Gathering.Detail.AwardStepsHint')}
    </p>
    <!-- Keyed on the task, so a list never speaks the previous task's pending sentence. -->
    {#key taskId}
      <SortableList
        items={steps}
        itemLabel={stageLabel}
        numbered
        {reorderable}
        alwaysOpen
        rowClass={stageRowClass}
        rowData={(step) => stageRowData(step, reorderable)}
        announcement={order.announcement}
        onReorder={(index, target) => order.reorder(index, target)}
        onReorderSettled={() => void order.flush()}
      >
        {#snippet row(step)}<ProgressiveStageRow
            stage={step}
            layout="stacked"
            inlineNumbers
            {stateChip}
          />{/snippet}
        {#snippet body(step)}<ProgressiveStageBand stage={step} tense="forecast" />{/snippet}
      </SortableList>
    {/key}
    <ProgressiveOrderNote
      canReorder={reorderable}
      isCustom={order.isCustom}
      {busy}
      actionsPlacement={notePlacement}
      text={localize('FABRICATE.App.Gathering.Detail.AwardStepsYours')}
      onReset={() =>
        void order.reset(localize('FABRICATE.App.Crafting.Detail.StageOrderResetAnnouncement'))}
    />
  </section>
{:else if hidden}
  <Caption
    text={localize('FABRICATE.App.Gathering.Detail.AwardStepsHidden')}
    data-gathering-award-steps-hidden=""
  />
{/if}

<style>
  .gathering-task-steps {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .gathering-task-steps-hint {
    margin: 0;
    font-size: 12px;
    line-height: 1.4;
    color: var(--fab-text-muted);
  }
</style>
