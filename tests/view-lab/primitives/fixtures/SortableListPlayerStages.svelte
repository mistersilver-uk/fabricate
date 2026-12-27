<!-- A progressive stage list, as `ProgressiveBody` wires `SortableList`, or stacked as `GatheringTaskSteps` does. -->
<script>
  import ProgressiveStageBand from '../../../../src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte';
  import ProgressiveStageRow, {
    stageLabel,
    stageRowClass,
    stageRowData,
  } from '../../../../src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte';

  let {
    component: Specimen,
    props = {},
    tense,
    layout = undefined,
    inlineNumbers = false,
  } = $props();

  function ignore() {}
</script>

<Specimen
  {...props}
  itemLabel={stageLabel}
  rowClass={stageRowClass}
  rowData={(stage) => stageRowData(stage, props.reorderable)}
  onReorder={ignore}
  onReorderSettled={ignore}
>
  {#snippet row(stage)}<ProgressiveStageRow {stage} {layout} {inlineNumbers} />{/snippet}
  {#snippet body(stage)}<ProgressiveStageBand {stage} {tense} />{/snippet}
</Specimen>
