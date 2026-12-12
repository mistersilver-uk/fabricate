<!-- Svelte 5 runes mode -->
<!-- The Workpiece view: an active iterative run's per-step progress, its step
     browser, the viewed step's card (the live workpiece, or a frozen past or future step) and its
     Actions taken table. Browsing never changes the step worked. After a press settles, focus goes
     where `journal.iterative.focusTarget` names. Each card's materials read the picks
     `journal.iterative.chooseMaterial` records. -->
<script>
  import { tick, untrack } from 'svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { withRollPromptOrigin } from '../../../util/rollPromptOrigin.js';
  import { materialViews } from '../../../../presenters/iterative/iterativeMaterials.js';
  import RunProgress from '../../../components/RunProgress.svelte';
  import StageCard from '../../../components/StageCard.svelte';
  import StageNav from '../../../components/StageNav.svelte';
  import AttemptTable from './AttemptTable.svelte';
  import WorkpieceStep from './WorkpieceStep.svelte';
  import { worldTimeAt } from '../../../../presenters/worldTimeLabel.js';
  import { focusSettled } from './workpieceFocus.js';
  import { restReading } from '../../../../presenters/iterative/iterativeRest.js';
  import {
    frozenFacts,
    frozenIo,
    frozenNote,
    stepHeading,
    stepView,
  } from '../../../../presenters/iterative/workpieceStepCard.js';
  import { formatAuthoredDuration } from '../../../util/formatDuration.js';
  import { presentStage, presentStageTools } from '../historyPresentation.js';
  import { quantityText } from '../runDetailPresentation.js';

  const STEP_FORMATS = Object.freeze({
    duration: formatAuthoredDuration,
    stageEvidence: presentStage,
    quantity: quantityText,
  });

  const K = Object.freeze({
    progress: 'FABRICATE.App.Journal.Progress.Label',
    open: 'FABRICATE.App.Journal.Iterative.Nav.Open',
    previous: 'FABRICATE.App.Journal.Iterative.Nav.Previous',
    next: 'FABRICATE.App.Journal.Iterative.Nav.Next',
    position: 'FABRICATE.App.Journal.Iterative.Nav.Position',
    return: 'FABRICATE.App.Journal.Iterative.Nav.Return',
    inputs: 'FABRICATE.App.Journal.Iterative.Begin.Inputs',
    tools: 'FABRICATE.App.Journal.StepDetails.RequiredTools',
  });

  /**
   * `runKey` is the journal's key for `run`, the one its busy and pressed state name; `now` is the
   * journal's world time, which a resting step and the supply are read at, and `whenOf` words a
   * moment through the `services` calendar. `startInputs` is the caller's drawing of the inputs
   * the step waiting to start takes, `(step) => snippet`, drawn above the progress.
   */
  let { run, runKey = '', journal = null, services = null, now = 0, startInputs = null } = $props();

  const iterative = $derived(run.iterative);
  const stages = $derived(iterative.progress?.stages ?? []);
  const focus = $derived(iterative.focusStepIndex ?? 0);
  const single = $derived(stages.length <= 1);
  const scope = $derived(`${runKey}:${focus}`);
  let browse = $state({ scope: '', index: null });
  const viewed = $derived(browse.scope === scope && browse.index !== null ? browse.index : focus);
  const view = $derived(stepView(focus, viewed));
  const stage = $derived(stages[viewed] ?? null);
  const runStep = $derived(run.steps?.[viewed] ?? null);
  const whenOf = $derived(worldTimeAt(services, localize));
  const rest = $derived(restReading(iterative.rest, { now, whenOf, localize }));
  const heading = $derived(stepHeading(stage, view, localize, rest));
  const pressed = $derived(journal?.iterative?.pressed ?? null);
  const saving = $derived(pressed?.runKey === runKey);
  const anyBusy = $derived(Boolean(journal?.busyRunKey));

  // The step waiting to be started takes its own inputs at the start, so its requirements, routes
  // and choices are drawn above the progress, beside the control that starts it. It is the
  // ordinary stage's requirement rail: the same projection, the same selection command.
  const startingStep = $derived(
    run.actions?.atStageStart === true && !iterative.redacted ? (run.currentStep ?? null) : null
  );
  const startingAvailability = $derived(startingStep?.selectionAvailability ?? null);
  // Its requirement rail, and the tools it needs with whether the character holds each.
  const startingRail = $derived(
    (startingAvailability?.requirements?.length ?? 0) > 0 ||
      (startingAvailability?.routes?.length ?? 0) > 1 ||
      (startingAvailability?.essencePool?.requirements?.length ?? 0) > 0
  );
  const startingTools = $derived(presentStageTools(startingStep?.detail?.tools, localize));
  const startingNeeds = $derived(startingRail || startingTools.length > 0);
  const startingIndex = $derived(Number.isInteger(run.stepIndex) ? run.stepIndex : focus);

  let root = $state(null);
  let lastSerial = untrack(() => journal?.iterative?.settled?.serial ?? 0);
  $effect(() => {
    const settled = journal?.iterative?.settled;
    if (!settled || settled.serial === lastSerial) return;
    lastSerial = settled.serial;
    if (settled.runKey !== runKey) return;
    const target = untrack(() => journal.iterative.focusTarget(run, settled.actionId));
    tick().then(() => focusSettled(root?.closest('[data-journal-detail]'), target));
  });

  function cardState(card) {
    if (saving && pressed.actionId === card.actionId) return 'busy';
    return card.enabled && !anyBusy ? 'ready' : 'disabled';
  }

  function materialsOf(card) {
    return materialViews({
      card,
      judge: iterative.materialJudge,
      picks: journal?.iterative?.materialPicks?.(run, card.actionId) ?? {},
      disabled: anyBusy,
      localize,
    });
  }

  function chooseMaterial(actionId, materialId, optionId) {
    journal?.iterative?.chooseMaterial?.(run, actionId, materialId, optionId);
  }

  function press(actionId, event) {
    return withRollPromptOrigin(event, () => journal?.iterative?.takeAction?.(run, actionId));
  }
</script>

{#snippet live()}
  <WorkpieceStep
    {iterative}
    {saving}
    {now}
    {rest}
    {whenOf}
    {cardState}
    {materialsOf}
    onPress={press}
    onChooseMaterial={chooseMaterial}
  />
{/snippet}

{#snippet startingBody()}{@render startInputs(startingStep)}{/snippet}

<div class="journal-workpiece" bind:this={root}>
  {#if startingNeeds && startInputs}
    <div data-iterative-start-inputs={startingIndex}>
      <StageCard
        stage={{
          status: 'current',
          name: single ? '' : (stages[startingIndex]?.name ?? ''),
          summary: localize(K.inputs),
        }}
        index={startingIndex}
        current
        state="current"
        showNumber={!single}
        io={startingTools.length > 0
          ? [{ kind: 'tools', label: localize(K.tools), items: startingTools }]
          : []}
        body={startingRail ? startingBody : null}
      />
    </div>
  {/if}
  <RunProgress
    {stages}
    current={focus}
    progress={iterative.progress?.percent ?? 0}
    note={iterative.progress?.note ?? ''}
    label={localize(K.progress)}
  />
  {#if !single && !iterative.redacted}
    <StageNav
      {stages}
      current={focus}
      view={viewed}
      onView={(index) => (browse = { scope, index })}
      stageLabel={(entry, index) => localize(K.open, { index: index + 1, name: entry?.name ?? '' })}
      previousLabel={localize(K.previous)}
      nextLabel={localize(K.next)}
      positionLabel={(index, count) => localize(K.position, { index: index + 1, count })}
      returnLabel={(index) => localize(K.return, { index: index + 1 })}
    />
  {/if}
  {#if stage}
    <div
      data-iterative-step-card={viewed}
      data-iterative-step-view={view}
      data-iterative-step-tag={view === 'live' && rest ? 'resting' : undefined}
    >
      <StageCard
        stage={{
          status: stage.status,
          name: iterative.redacted || single ? '' : stage.name,
          summary: iterative.redacted ? '' : heading.sub,
        }}
        index={viewed}
        current={view === 'live'}
        state={stage.status === 'failed' ? 'failed' : view === 'live' ? 'current' : view}
        tag={iterative.redacted ? null : heading.tag}
        showHeading={!iterative.redacted}
        showNumber={!single}
        body={view === 'live' ? live : null}
        facts={view === 'live'
          ? []
          : frozenFacts({ stage, runStep, view, heading, localize, formats: STEP_FORMATS })}
        io={view === 'live'
          ? []
          : frozenIo({ stage, runStep, view, localize, formats: STEP_FORMATS })}
        note={view === 'live' ? '' : frozenNote(view, localize)}
      />
    </div>
  {/if}
  <AttemptTable
    attempts={iterative.attempts ?? []}
    compacted={iterative.compactedCount ?? 0}
    {scope}
    isOtherWindow={(row) => journal?.iterative?.isOtherWindow?.(run, row) === true}
  />
</div>

<style>
  .journal-workpiece {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
</style>
