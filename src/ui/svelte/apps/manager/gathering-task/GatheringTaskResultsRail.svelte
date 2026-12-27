<!-- Svelte 5 runes mode -->
<!--
  The task editor's Results rail, in a mode that draws one (`gatheringTaskRails.js`): the draft as
  the player's list draws it, then the shared try-out roll with the mode's own reading of what the
  attempt awards. A mode adds its reader and body here; "What each outcome yields" is not drawn.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `studio` | the task studio | required | Reads `editing`, `mode`, `system`, `staminaOn`, `nodeEconomy`, `components` and `currencyUnits`, and rolls through `trySandbox`. |
  | `actors` | `[{ id, name, img }]` | the world's player characters | The Preview-as roster. |
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import InspectorPanel from '../InspectorPanel.svelte';
  import { listPreviewActors } from '../checks/checkPreview.js';
  import { routedTryReading } from './gatheringRoutedTryModel.js';
  import { playerPreviewTask, previewNodePool } from './gatheringTaskPlayerPreviewModel.js';
  import GatheringTaskPreviewCard from './GatheringTaskPreviewCard.svelte';
  import GatheringTaskRoutedTryBody from './GatheringTaskRoutedTryBody.svelte';
  import GatheringTaskTryRoll from './GatheringTaskTryRoll.svelte';

  let { studio, actors = listPreviewActors() } = $props();

  const task = $derived(studio.editing);
  const pool = $derived(previewNodePool(task, studio.nodeEconomy));
  const row = $derived(
    playerPreviewTask({
      task,
      mode: studio.mode,
      system: studio.system,
      staminaOn: studio.staminaOn,
      pool,
      nodes: pool?.max ?? 0,
      toolsMissing: false,
      components: studio.components,
      currencyUnits: studio.currencyUnits ?? [],
      localize,
    })
  );
  const routedReading = (result) =>
    routedTryReading({ task, system: studio.system, result, text: localizeOr });
</script>

<InspectorPanel data-gathering-task-results-rail={studio.mode}>
  <div class="manager-gathering-task-results-rail">
    <GatheringTaskPreviewCard {row} />
    {#if studio.mode === 'routed'}
      <GatheringTaskTryRoll {studio} {actors} chipOf={(result) => routedReading(result)?.chip}>
        {#snippet body(result)}
          {@const reading = routedReading(result)}
          {#if reading}
            <GatheringTaskRoutedTryBody {reading} />
          {/if}
        {/snippet}
      </GatheringTaskTryRoll>
    {/if}
  </div>
</InspectorPanel>

<style>
  .manager-gathering-task-results-rail {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-4);
  }
</style>
