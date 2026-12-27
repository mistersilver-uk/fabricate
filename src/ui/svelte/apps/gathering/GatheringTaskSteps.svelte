<!-- Svelte 5 runes mode -->
<!--
  A clear Progressive task's award steps in the player's task inspector: crafting's `SortableList`
  with `ProgressiveStageRow` stacked in each row, its numbers read as crafting's inline row reads
  them, in the viewer's order, each step's "Reached at" total worked out again after a move. A step
  whose component has no DC says so in a chip; the listing refuses that task. A step whose
  component can fire a complication opens to crafting's "This can go wrong" band,
  `ProgressiveStageBand` in the forecast tense, which rides on the step and so moves with it. A
  task that forbids re-ordering draws no grip and no chevrons, and says the GM set the order; the
  hint says the order is the player's to choose only where it is. There is no reset, as crafting
  has none.

  `order` is `createGatheringStepOrder`'s answer, held by the inspector, whose Attempt sends it.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import SortableList from '../../components/SortableList.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import ProgressiveStageBand from '../crafting/detail/ProgressiveStageBand.svelte';
  import ProgressiveStageRow, {
    stageLabel,
    stageRowClass,
    stageRowData,
  } from '../crafting/detail/ProgressiveStageRow.svelte';

  let { order, taskId = '' } = $props();

  const steps = $derived(order?.steps ?? []);
  const reorderable = $derived(order?.reorderable === true);
</script>

{#snippet stateChip(step)}
  {#if step?.difficulty == null}
    <Chip tone="warning" density="row" data-gathering-step-no-dc
      >{localize('FABRICATE.App.Gathering.Detail.StepNoDc')}</Chip
    >
  {/if}
{/snippet}

{#if steps.length > 0}
  <section class="gathering-task-steps" data-gathering-award-steps>
    <Kicker as="p">{localize('FABRICATE.App.Gathering.Detail.AwardSteps')}</Kicker>
    <p class="gathering-task-steps-hint">
      {localize(
        reorderable
          ? 'FABRICATE.App.Gathering.Detail.AwardStepsHintReorder'
          : 'FABRICATE.App.Gathering.Detail.AwardStepsHint'
      )}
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
    {#if !reorderable}
      <p class="gathering-task-steps-hint" data-progressive-stage-fixed-note>
        {localize('FABRICATE.App.Crafting.Detail.StageOrderFixed')}
      </p>
    {/if}
  </section>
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
