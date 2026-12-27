<!-- Svelte 5 runes mode -->
<!--
  The task editor's Results rail, in a mode that draws one (`gatheringTaskRails.js`): the draft as
  the player's list draws it, then the shared try-out roll with the mode's own reading of what the
  attempt awards. A mode adds its reader and body here. Routed draws "What each outcome yields"
  under the player row and before the roll: the projected row's own tiers, as the player's
  inspector draws them.
  d100 draws its rules' chances under the roll, and on its Failure tab what a failed attempt does
  in the roll's place, then, in the player card's place, the failed-attempt card: what a character
  walks away with, at every width. Progressive draws its award steps
  under the roll, and after one the state the engine's award report gives each; its held roll also
  drops when a step component's DC or complications change.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `studio` | the task studio | required | Reads `editing`, `editorTab`, `mode`, `system`, `rules`, `systemConfig`, `staminaOn`, `nodeEconomy`, `components` and `currencyUnits`, and rolls through `trySandbox`. |
  | `actors` | `[{ id, name, img }]` | the world's player characters | The Preview-as roster. |
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { formatAuthoredDuration } from '../../../util/formatDuration.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { activityPermitsFailureResults } from '../../../../../utils/failureResultPolicy.js';
  import InspectorPanel from '../InspectorPanel.svelte';
  import { listPreviewActors } from '../checks/checkPreview.js';
  import { d100FailurePreview } from './gatheringD100FailurePreview.js';
  import { failedAttemptCard } from './gatheringFailedAttemptCard.js';
  import { d100AuthoredChances, d100CapNote, d100TryReading } from './gatheringD100TryModel.js';
  import {
    progressiveAwardNote,
    progressiveBlocked,
    progressiveComplicationsOff,
    progressiveSteps,
    progressiveTryReading,
  } from './gatheringProgressiveTryModel.js';
  import { routedTryReading } from './gatheringRoutedTryModel.js';
  import { playerPreviewTask, previewNodePool } from './gatheringTaskPlayerPreviewModel.js';
  import GatheringTaskD100Chances from './GatheringTaskD100Chances.svelte';
  import GatheringTaskD100FailureRail from './GatheringTaskD100FailureRail.svelte';
  import GatheringTaskD100TryBody from './GatheringTaskD100TryBody.svelte';
  import GatheringTaskFailedPlayerCard from './GatheringTaskFailedPlayerCard.svelte';
  import GatheringTaskPreviewCard from './GatheringTaskPreviewCard.svelte';
  import GatheringTaskProgressiveLadder from './GatheringTaskProgressiveLadder.svelte';
  import GatheringTaskRoutedTiers from './GatheringTaskRoutedTiers.svelte';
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
      currencyUnits: studio.currencyUnits ?? [],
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
  // The failed-attempt card in the player row's place: what a character walks away with.
  const failedCard = $derived(
    failure
      ? failedAttemptCard({
          row,
          preview: failure,
          task,
          system: studio.system,
          rules: studio.rules,
          staminaOn: studio.staminaOn,
          pool,
          duration: formatAuthoredDuration(row?.duration?.seconds ?? 0, { localize }),
          text: localizeOr,
          localize,
        })
      : null
  );
  const authored = $derived(
    studio.mode === 'd100'
      ? d100AuthoredChances({ task, system: studio.system, components: studio.components })
      : []
  );
  const complicationsOn = $derived(studio.rules?.progressiveComplications !== false);
  const progressiveReading = (result) =>
    progressiveTryReading({
      task,
      system: studio.system,
      result,
      components: studio.components,
      complicationsOn,
      text: localizeOr,
    });
  const steps = $derived(
    studio.mode === 'progressive'
      ? progressiveSteps({
          task,
          system: studio.system,
          components: studio.components,
          text: localizeOr,
        })
      : []
  );
  const awardNote = $derived(
    studio.mode === 'progressive' ? progressiveAwardNote(studio.system, localizeOr) : ''
  );
  const offNote = $derived(progressiveComplicationsOff(steps, complicationsOn, localizeOr));
  // What a held Progressive roll reads beyond the draft: each step component's DC and
  // complications, so a change to one drops the roll.
  const stepFacts = $derived(
    steps.map((step) => [step.componentId, step.dc, step.complications, complicationsOn])
  );
  const capNote = $derived(
    authored.some((rule) => rule.capped) ? d100CapNote(studio.system, localizeOr) : ''
  );
</script>

<InspectorPanel
  data-gathering-task-results-rail={studio.mode}
  data-gathering-task-rail-tab={failure ? 'failure' : 'results'}
>
  <div class="manager-gathering-task-results-rail">
    {#if studio.mode === 'routed'}
      <GatheringTaskPreviewCard
        {row}
        caption={localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.Preview.CaptionRouted',
          "The task card in the player app's gathering list, and what each outcome yields."
        )}><GatheringTaskRoutedTiers {row} /></GatheringTaskPreviewCard
      >
    {:else if !failure}
      <GatheringTaskPreviewCard {row} />
    {/if}
    {#if studio.mode === 'routed'}
      <GatheringTaskTryRoll {studio} {actors} read={routedReading}>
        {#snippet body(result)}
          {@const reading = routedReading(result)}
          {#if reading}
            <GatheringTaskRoutedTryBody {reading} />
          {/if}
        {/snippet}
      </GatheringTaskTryRoll>
    {:else if studio.mode === 'progressive'}
      <GatheringTaskTryRoll {studio} {actors} read={progressiveReading} holdOn={stepFacts}>
        {#snippet body(result)}
          {@const reading = progressiveReading(result)}
          {#if reading}
            <GatheringTaskProgressiveLadder
              steps={reading.steps}
              total={reading.total}
              cut={reading.cut}
              note={[reading.note, reading.diceNote, offNote].filter(Boolean).join(' ')}
            />
          {/if}
        {/snippet}
        {#snippet idle()}
          <GatheringTaskProgressiveLadder
            {steps}
            note={[awardNote, offNote].filter(Boolean).join(' ')}
            blocked={progressiveBlocked(steps, localizeOr)}
          />
        {/snippet}
      </GatheringTaskTryRoll>
    {:else if failure}
      <!-- The tab's own reading leads, as the prototype orders it, and the player card follows. -->
      <GatheringTaskD100FailureRail preview={failure} />
      {#if failedCard}<GatheringTaskFailedPlayerCard card={failedCard} />{/if}
    {:else if studio.mode === 'd100'}
      <GatheringTaskTryRoll
        {studio}
        {actors}
        read={d100Reading}
        empty={authored.length === 0
          ? localizeOr(
              'FABRICATE.Admin.Manager.Environment.Tasks.Try.NoRules',
              'No drop rule is on, so an attempt finds nothing.'
            )
          : ''}
      >
        {#snippet body(result, actorName)}
          {@const reading = d100Reading(result)}
          {#if reading}
            <GatheringTaskD100TryBody {reading} {actorName} />
          {/if}
        {/snippet}
        {#snippet idle()}
          <GatheringTaskD100Chances
            rows={authored}
            {capNote}
            caption={localizeOr(
              'FABRICATE.Admin.Manager.Environment.Tasks.Try.ChancesUnrolled',
              'Chances before place, weather, time of day and character. Roll to read them for the character you pick.'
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
