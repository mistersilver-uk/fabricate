<!-- Svelte 5 runes mode -->
<!--
  The task editor's Results rail, in a mode that draws one (`gatheringTaskRails.js`): the draft as
  the player's list draws it, then the shared try-out roll with the mode's own reading of what the
  attempt awards. A mode adds its reader and body here; "What each outcome yields" is not drawn.
  d100 draws its rules' chances under the roll, and on its Failure tab what a failed attempt does
  in the roll's place.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `studio` | the task studio | required | Reads `editing`, `editorTab`, `mode`, `system`, `rules`, `systemConfig`, `staminaOn`, `nodeEconomy`, `components` and `currencyUnits`, and rolls through `trySandbox`. |
  | `actors` | `[{ id, name, img }]` | the world's player characters | The Preview-as roster. |
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { activityPermitsFailureResults } from '../../../../../utils/failureResultPolicy.js';
  import InspectorPanel from '../InspectorPanel.svelte';
  import { listPreviewActors } from '../checks/checkPreview.js';
  import { d100FailurePreview } from './gatheringD100FailurePreview.js';
  import { d100AuthoredChances, d100TryReading } from './gatheringD100TryModel.js';
  import { routedTryReading } from './gatheringRoutedTryModel.js';
  import { playerPreviewTask, previewNodePool } from './gatheringTaskPlayerPreviewModel.js';
  import GatheringTaskD100Chances from './GatheringTaskD100Chances.svelte';
  import GatheringTaskD100FailureRail from './GatheringTaskD100FailureRail.svelte';
  import GatheringTaskD100TryBody from './GatheringTaskD100TryBody.svelte';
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
  const d100Reading = (result) =>
    d100TryReading({
      system: studio.system,
      result,
      components: studio.components,
      text: localizeOr,
    });
  // Drops keeps the roll; Failure reads a failure in its place while the system can fail one.
  const failure = $derived(
    studio.mode === 'd100' && studio.editorTab === 'failure'
      ? d100FailurePreview({
          task,
          system: studio.system,
          rules: studio.rules,
          events: studio.systemConfig?.events ?? [],
          awards: activityPermitsFailureResults(studio.system, 'gathering'),
          components: studio.components,
          currencyUnits: studio.currencyUnits ?? [],
          text: localizeOr,
        })
      : null
  );
  const authored = $derived(
    studio.mode === 'd100'
      ? d100AuthoredChances({ task, system: studio.system, components: studio.components })
      : []
  );
</script>

<InspectorPanel
  data-gathering-task-results-rail={studio.mode}
  data-gathering-task-rail-tab={failure ? 'failure' : 'results'}
>
  <div class="manager-gathering-task-results-rail">
    <GatheringTaskPreviewCard {row} />
    {#if studio.mode === 'routed'}
      <GatheringTaskTryRoll {studio} {actors} read={routedReading}>
        {#snippet body(result)}
          {@const reading = routedReading(result)}
          {#if reading}
            <GatheringTaskRoutedTryBody {reading} />
          {/if}
        {/snippet}
      </GatheringTaskTryRoll>
    {:else if failure}
      <GatheringTaskD100FailureRail preview={failure} />
    {:else if studio.mode === 'd100'}
      <GatheringTaskTryRoll {studio} {actors} read={d100Reading}>
        {#snippet body(result, actorName)}
          {@const reading = d100Reading(result)}
          {#if reading}
            <GatheringTaskD100TryBody {reading} {actorName} />
          {/if}
        {/snippet}
        {#snippet idle()}
          <GatheringTaskD100Chances
            rows={authored}
            caption={localizeOr(
              'FABRICATE.Admin.Manager.Environment.Tasks.Try.ChancesAuthored',
              'Authored chances, before place, weather, time of day and character. Roll to read them for the character you pick.'
            )}
          />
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
