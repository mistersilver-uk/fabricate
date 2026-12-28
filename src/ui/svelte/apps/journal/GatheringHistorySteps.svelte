<!-- Svelte 5 runes mode -->
<!--
  A finished Progressive gathering run's award steps in the Journal, in the order its total was
  spent, each with the state its record names: Reached, Partial, Skipped or Not reached. The rows
  are salvage's and crafting's own `ProgressiveStageRow` in a fixed `SortableList`, with the state
  as a chip, so the record reads as the list the player arranged before the roll.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `steps` | `presentGatheringFacts(...).steps` | `[]` | Each `{ id, name, img, state, stateLabel }`; nothing is drawn for none. |
  | `label` | string | `''` | The list's accessible name, already localized. |
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import SortableList from '../../components/SortableList.svelte';
  import { statusChipTone } from '../../util/statusChipTone.js';
  import ProgressiveStageRow, {
    stageLabel,
    stageRowClass,
    stageRowData,
  } from '../crafting/detail/ProgressiveStageRow.svelte';
  import { STEP_STATES } from './gatheringHistoryFacts.js';

  let { steps = [], label = '' } = $props();
</script>

{#snippet stateChip(step)}
  {@const pill = STEP_STATES[step.state] ?? STEP_STATES.notReached}
  <span data-history-step-state={step.state}>
    <Chip tone={statusChipTone(pill.tone)} icon={pill.icon}>{step.stateLabel}</Chip>
  </span>
{/snippet}

{#if steps.length > 0}
  <SortableList
    items={steps}
    itemLabel={stageLabel}
    numbered
    reorderable={false}
    rowClass={stageRowClass}
    rowData={(step) => stageRowData(step, false)}
    ariaLabel={label}
    data-history-steps=""
  >
    {#snippet row(step)}<ProgressiveStageRow stage={step} layout="stacked" {stateChip} />{/snippet}
  </SortableList>
{/if}
