<!-- Svelte 5 runes mode -->
<!--
  A clear Progressive task's award steps in the player's task inspector: crafting's `SortableList`
  with `ProgressiveStageRow` stacked in each row, in the viewer's order, each step's "Reached at"
  total worked out again after a move. A task that forbids re-ordering draws no grip and no
  chevrons, and says the GM set the order. There is no reset, as crafting has none.

  `order` is `createGatheringStepOrder`'s answer, held by the inspector, whose Attempt sends it.
-->
<script>
  import Kicker from '../../components/Kicker.svelte';
  import SortableList from '../../components/SortableList.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import ProgressiveStageRow, {
    stageLabel,
    stageRowClass,
    stageRowData,
  } from '../crafting/detail/ProgressiveStageRow.svelte';

  let { order, taskId = '' } = $props();

  const steps = $derived(order?.steps ?? []);
  const reorderable = $derived(order?.reorderable === true);
</script>

{#if steps.length > 0}
  <section class="gathering-task-steps" data-gathering-award-steps>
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
            longThreshold
          />{/snippet}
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
