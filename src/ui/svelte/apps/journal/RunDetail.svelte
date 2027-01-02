<!-- Svelte 5 runes mode -->
<script>
  import GcBlocks from '../../gc/GcBlocks.svelte';
  import { creditFor } from '../../gc/groupViews.js';
  import { localize } from '../../util/foundryBridge.js';
  import { formatAuthoredDuration } from '../../util/formatDuration.js';
  import { statusChipTone } from '../../util/statusChipTone.js';
  import { worldTimeLabel } from '../../../presenters/worldTimeLabel.js';
  import { runStageAnchor } from '../../../presenters/runStageAnchor.js';
  import { isTerminalRunStatus } from '../../../../systems/runLifecycleState.js';
  import { withRollPromptOrigin } from '../../util/rollPromptOrigin.js';
  import Callout from '../../components/Callout.svelte';
  import Chip from '../../components/Chip.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import Notice from '../../components/Notice.svelte';
  import RunProgress from '../../components/RunProgress.svelte';
  import StageCard from '../../components/StageCard.svelte';
  import StageNav from '../../components/StageNav.svelte';
  import { runAttentionPresentation, runStatusPresentation } from './journalRunStatus.js';
  import { runStateNotice } from './runStateNotice.js';
  import { leadingIterativeNotice } from '../../../presenters/iterative/iterativeRestNotice.js';
  import { stageHeadingName } from './stageHeading.js';
  import { journalHeaderMeta } from './journalHeaderMeta.js';
  import { numberOrNaN, producedPreviewRows, runGuidanceKey } from './runDetailPresentation.js';
  import { offerRetainedClaimRelease } from './runRecovery.js';
  import PlayerDetailHeader from '../PlayerDetailHeader.svelte';
  import ActionsPanel from './ActionsPanel.svelte';
  import RunAwardChoice from './RunAwardChoice.svelte';
  import StepDetails from './StepDetails.svelte';
  import TimeRemainingBox from './TimeRemainingBox.svelte';
  import HistoricalRunDetail from './HistoricalRunDetail.svelte';
  import RecoveryEvidence from './RecoveryEvidence.svelte';
  import ThisRun from './ThisRun.svelte';
  import CraftingYieldPreview from './CraftingYieldPreview.svelte';
  import GatheringYieldPreview from './GatheringYieldPreview.svelte';
  import RunSummary from './RunSummary.svelte';
  import StageFutureInputs from './StageFutureInputs.svelte';
  import RunNoticeEvidence from './RunNoticeEvidence.svelte';
  import WorkpieceView from './iterative/WorkpieceView.svelte';
  import { presentStage, presentStageTools } from './historyPresentation.js';

  let { run = null, journal = null, now = 0, services = null } = $props();

  const status = $derived(String(run?.derivedStatus ?? run?.status ?? 'inProgress'));
  const statusView = $derived(
    runStatusPresentation(run?.recoveryEvidence?.status === 'planned' ? 'inProgress' : status)
  );
  const terminal = $derived(isTerminalRunStatus(status));
  const workpiece = $derived(terminal ? null : (run?.iterative ?? null));
  // The Active row's "waiting on you" signal, so the opened run agrees with its list.
  const attention = $derived(runAttentionPresentation(run, now));
  const stages = $derived(Array.isArray(run?.steps) ? run.steps : []);
  const currentIndex = $derived(
    terminal ? runStageAnchor(run) : Math.max(0, Number(run?.stepIndex) || 0)
  );
  const viewedIndex = $derived(
    journal?.viewedStageIndex == null
      ? currentIndex
      : Math.max(0, Number(journal.viewedStageIndex) || 0)
  );
  const viewedStage = $derived(stages[viewedIndex] ?? run?.currentStep ?? null);
  const viewedEvidence = $derived(presentStage(viewedStage, localize));
  const currentStage = $derived(run?.currentStep ?? stages[currentIndex] ?? null);
  const currentGate = $derived(run?.timeGate ?? currentStage?.timeGate ?? null);
  const viewedIsCurrent = $derived(stages.length === 0 || viewedIndex === currentIndex);
  const singleStage = $derived(stages.length === 1);
  const stageName = $derived(
    stageHeadingName({ singleStage, stage: viewedStage, index: viewedIndex, localize })
  );
  const stageTag = $derived.by(() => {
    if (!viewedIsCurrent) return null;
    if (!((status === 'ready' && run?.actions?.execute === true) || run?.pauseState)) return null;
    return {
      label: localize(
        run?.pauseState
          ? 'FABRICATE.App.Journal.Stage.State.paused'
          : 'FABRICATE.App.Journal.History.YourMove'
      ),
      tone: run?.pauseState ? 'warning' : 'positive',
    };
  });
  const summaryGate = $derived(viewedStage?.timeGate ?? (viewedIsCurrent ? currentGate : null));
  // The bar reads the gate's deadline, never elapsed wall time. `applyResume`
  // re-anchors `availableAt` past every paused second, so `required - remaining` carries any
  // number of pause cycles already and agrees with the remaining-time labels beside it.
  const elapsed = $derived.by(() => {
    const required = Number(currentGate?.requiredSeconds);
    if (!(Number.isFinite(required) && required > 0)) return status === 'ready' ? 100 : 0;
    const pausedRemaining = numberOrNaN(run?.pauseState?.remainingSeconds);
    const gateRemaining = Number(currentGate?.availableAt) - now;
    const remaining = Number.isFinite(pausedRemaining) ? pausedRemaining : gateRemaining;
    if (!Number.isFinite(remaining)) return 0;
    return Math.max(0, Math.min(100, ((required - remaining) / required) * 100));
  });
  const progressBlocker = $derived(
    run?.pauseState ? localize('FABRICATE.App.Journal.Notice.PausedTitle') : ''
  );

  const gatheringYield = $derived(run?.gatheringYield ?? null);
  const craftingYield = $derived.by(() => {
    if (run?.redacted === true || viewedIndex < currentIndex) return null;
    const preview = viewedIsCurrent ? run?.craftingYield : viewedStage?.yieldPreview;
    return preview?.source === 'preview' && preview.stageIndex === viewedIndex ? preview : null;
  });
  const resolutionModeLabel = $derived(
    gatheringYield?.mode
      ? localize(gatheringYield.labelKey ?? `FABRICATE.App.Journal.Mode.${gatheringYield.mode}`)
      : (run?.resolutionModeLabel ?? '')
  );
  const finishedLabel = $derived(calendarLabel(run?.finishedAt));
  const headerFacts = $derived(
    journalHeaderMeta(run, { modeLabel: resolutionModeLabel, terminal, finishedLabel, localize })
  );
  const readyAtLabel = $derived(
    viewedIsCurrent && run?.pauseState ? '' : calendarLabel(summaryGate?.availableAt)
  );
  const confirmedNoCheck = $derived(
    !run?.redacted &&
      (viewedStage?.detail?.checkKind === 'none' ||
        (['simple', 'straight'].includes(gatheringYield?.mode) && !gatheringYield.rolled))
  );
  const runIdentity = $derived(
    String(
      run?.key ??
        JSON.stringify([run?.actorUuid ?? null, run?.runType ?? 'crafting', run?.id ?? null])
    )
  );
  const commandError = $derived(
    journal?.commandError?.runKey === runIdentity ? journal.commandError : null
  );
  const transient = $derived(journal?.commandResult?.runKey === runIdentity);
  // ONE run, ONE state, ONE notice — see `runStateNotice.js`.
  const stateNotice = $derived(
    runStateNotice(run, localize, leadingIterativeNotice(journal, run, localize, { now, services }))
  );
  let reconciling = $state(false);

  /** Offer the active GM the two dispositions the authority honours, then record one. */
  async function releaseRetainedClaim() {
    const claim = stateNotice?.claim;
    if (!claim || reconciling) return;
    await offerRetainedClaimRelease({
      claim,
      services,
      localize,
      onBusy: (busy) => (reconciling = busy),
      onRecorded: () => journal?.load?.(true),
    });
  }

  const showActions = $derived(
    !terminal && (run?.manualAdvance === true || Object.values(run?.actions ?? {}).some(Boolean))
  );
  const currentHasCheck = $derived(
    Boolean(currentStage?.detail?.checkLabel || currentStage?.lastCheckResult)
  );
  const guidanceKey = $derived(
    runGuidanceKey(run, {
      terminal,
      workpiece,
      viewedIsCurrent,
      viewedIndex,
      currentIndex,
      currentHasCheck,
      confirmedNoCheck,
    })
  );
  const guidance = $derived(
    viewedIsCurrent ? localize(guidanceKey) : localize(guidanceKey, { index: currentIndex + 1 })
  );

  function stageState(index) {
    const stageStatus = stages[index]?.status;
    if (stageStatus === 'failed') return 'failed';
    if (index < currentIndex) return 'past';
    if (index > currentIndex) return 'future';
    return run?.pauseState ? 'paused' : 'current';
  }
  function hasTimestamp(value) {
    return value !== null && value !== undefined && Number.isFinite(Number(value));
  }
  function calendarLabel(value) {
    if (!hasTimestamp(value)) return '';
    const components = services?.getWorldTimeComponents?.(Number(value)) ?? null;
    return worldTimeLabel(components, { localize });
  }
  function stageFacts(stage) {
    const facts = [];
    if (Number(stage?.detail?.requiredSeconds) > 0)
      facts.push({
        id: 'time',
        icon: 'fas fa-clock',
        label: localize('FABRICATE.App.Journal.StepDetails.RequiresTime'),
        value: formatAuthoredDuration(stage.detail.requiredSeconds, { localize }),
      });
    if (viewedIndex > currentIndex && stage?.detail?.checkLabel)
      facts.push({
        id: 'check',
        label: localize('FABRICATE.App.Journal.StepDetails.Check'),
        value: stage.detail.checkLabel,
      });
    if (viewedIndex < currentIndex)
      facts.push({
        id: 'roll',
        icon: 'fas fa-dice-d20',
        label: localize('FABRICATE.App.Journal.StepDetails.RollLabel'),
        value: presentStage(stage, localize).resolution,
      });
    if (viewedIndex < currentIndex && stage?.detail?.failureText)
      facts.push({
        id: 'failure',
        icon: 'fas fa-triangle-exclamation',
        label: localize('FABRICATE.App.Journal.StepDetails.Failure'),
        value: stage.detail.failureText,
      });
    if (viewedIndex <= currentIndex && stage?.selectedRequirementSnapshot?.name)
      facts.push({
        id: 'route',
        label: localize('FABRICATE.App.Journal.Stage.Route'),
        value: stage.selectedRequirementSnapshot.name,
      });
    return facts;
  }

  function stageIo(preview, inputs) {
    const text = (key) => localize(`FABRICATE.App.Journal.History.${key}`);
    const past = viewedIndex < currentIndex;
    const produced = !past
      ? producedPreviewRows(craftingYield?.entries, localize)
      : viewedEvidence.produced;
    const io = [
      {
        kind: 'produced',
        label: text(past ? 'Produced' : viewedIsCurrent ? 'Produces' : 'WillProduce'),
        items: produced,
        content: craftingYield && craftingYield.presentation !== 'entries' ? preview : null,
        emptyText: text(
          past && viewedStage?.createdResultsRecorded ? 'NothingBanked' : 'NotRecorded'
        ),
      },
    ];
    if (!viewedIsCurrent)
      io.unshift({
        kind: 'consumed',
        label: text(past ? 'Consumed' : 'WillConsume'),
        items: past ? viewedEvidence.consumed : [],
        content: !past ? inputs : null,
        emptyText: text('NotRecorded'),
      });
    // REQUIRED tools, as the same four-column card the history tools section draws. The domain
    // has no "primary" tool, so the stage lists every tool it needs rather than electing one.
    const tools = viewedStage?.detail?.tools ?? [];
    if (tools.length > 0)
      io.push({
        kind: 'tools',
        label: localize('FABRICATE.App.Journal.StepDetails.RequiredTools'),
        items: presentStageTools(tools, localize),
        emptyText: text('NotRecorded'),
      });
    return io;
  }
</script>

<article
  class="journal-detail"
  data-journal-detail
  data-run-key={run?.key ?? run?.id}
  data-workpiece={workpiece ? '' : undefined}
  data-iterative-steps={workpiece?.progress?.stages?.length}
  data-iterative-refund={workpiece ? (run?.refundOnCancel === false ? 'off' : 'on') : undefined}
  data-iterative-enabled={workpiece?.cards?.filter((card) => card.enabled).length}
  data-iterative-viewer={workpiece?.viewer}
  data-iterative-redacted={workpiece ? String(workpiece.redacted === true) : undefined}
>
  <!-- The controls and the state they are refused by read as ONE block, not as a callout
       floating beside the buttons it talks about. -->
  <section class="journal-detail-state">
    <header class="journal-detail-header">
      <PlayerDetailHeader name={run?.names?.title ?? ''} art={run?.img ?? ''} icon="fas fa-hammer">
        {#snippet meta()}
          {#each headerFacts as fact, index (index)}<span data-header-fact>{fact}</span>{/each}
        {/snippet}
        {#snippet chips()}
          <Chip
            density="list"
            tone={statusChipTone(statusView.tone)}
            icon={`fas ${statusView.icon}`}>{localize(statusView.labelKey)}</Chip
          >
          {#if attention}<Chip
              density="list"
              tone={statusChipTone(attention.tone)}
              icon={`fas ${attention.icon}`}
              data-run-attention={attention.kind}
              >{localize(attention.labelKey, attention.data)}</Chip
            >{/if}
          {#if run?.blindSecretPreview}<Chip density="list" tone="warning" icon="fas fa-eye-slash"
              >{localize('FABRICATE.App.Journal.BlindSecret.Badge')}</Chip
            >{/if}
        {/snippet}
      </PlayerDetailHeader>
      {#if showActions}<ActionsPanel {run} {journal} {now} />{/if}
    </header>

    {#if stateNotice}
      <!-- ratchet-exempt(design-system): the spread is `runStateNotice`'s `hooks`, which holds `data-journal-*` names only -->
      <Notice
        tone={stateNotice.tone}
        blocking={stateNotice.blocking}
        title={stateNotice.title}
        detail={stateNotice.detail}
        icon={stateNotice.icon ?? ''}
        evidence={stateNotice.ledger || stateNotice.started || stateNotice.yields?.length
          ? noticeEvidence
          : null}
        {...stateNotice.hooks}
        action={stateNotice.claim
          ? {
              label: localize('FABRICATE.App.Journal.Recovery.Action'),
              onClick: releaseRetainedClaim,
            }
          : null}
      />
    {:else if workpiece}
      <EmptyState
        inline
        icon="fas fa-clock-rotate-left"
        hint={localize('FABRICATE.App.Journal.Iterative.Notice.Idle')}
        data-iterative-idle=""
      />
    {/if}
    {#snippet noticeEvidence()}<RunNoticeEvidence notice={stateNotice} />{/snippet}
    <RunAwardChoice {run} {journal} />
  </section>

  {#if stateNotice?.evidence}<RecoveryEvidence {run} {services} {journal} />{/if}

  {#if commandError}
    <Notice
      tone="danger"
      title={commandError.message || localize('FABRICATE.App.Journal.CommandError.Fallback')}
      detail={localize('FABRICATE.App.Journal.CommandError.Detail')}
      action={{
        label: localize('FABRICATE.App.Journal.Retry'),
        onClick: (event) => withRollPromptOrigin(event, () => journal?.retryCommandError?.()),
      }}
      data-journal-command-error="true"
    />
  {/if}

  {#if terminal}
    <HistoricalRunDetail {run} {services} {transient} {journal} />
  {:else}
    {#if workpiece}
      {#snippet startInputs(step)}
        <StepDetails {step} {run} {journal} editable={run?.actions?.setSelection === true} />
      {/snippet}
      <WorkpieceView {run} runKey={runIdentity} {journal} {services} {now} {startInputs} />
    {:else if stages.length > 0}
      <section class="journal-detail-stages" data-journal-stages>
        <RunProgress
          {stages}
          current={currentIndex}
          progress={elapsed}
          blocker={progressBlocker}
          label={localize('FABRICATE.App.Journal.Progress.Label')}
        />
        <StageNav
          {stages}
          current={currentIndex}
          view={viewedIndex}
          onView={(index) => journal?.viewStage?.(run, index)}
          stageLabel={(stage, index) =>
            localize('FABRICATE.App.Journal.Stage.Open', {
              index: index + 1,
              name: stage?.stepName ?? '',
            })}
          previousLabel={localize('FABRICATE.App.Journal.Stage.Previous')}
          nextLabel={localize('FABRICATE.App.Journal.Stage.Next')}
          positionLabel={(index, count) =>
            localize('FABRICATE.App.Journal.Stage.Position', { index: index + 1, count })}
          returnLabel={(index) =>
            localize('FABRICATE.App.Journal.Stage.Return', { index: index + 1 })}
        />
        {#if viewedStage}
          <StageCard
            stage={{
              status: viewedStage.status,
              name: stageName,
              summary:
                stages.length > 1 && viewedIsCurrent
                  ? viewedStage.presentationSnapshot?.description || ''
                  : viewedStage.detail?.summary || '',
            }}
            index={viewedIndex}
            current={viewedIndex === currentIndex}
            state={stageState(viewedIndex)}
            tag={stageTag}
            facts={stageFacts(viewedStage)}
            showHeading={!singleStage || Boolean(stageName) || Boolean(stageTag)}
            showNumber={!singleStage}
            io={stageIo(craftingPreview, futureInputs)}
            note={!viewedIsCurrent
              ? localize(
                  viewedIndex < currentIndex
                    ? 'FABRICATE.App.Journal.History.PastNote'
                    : 'FABRICATE.App.Journal.History.FutureNote'
                )
              : ''}
          >
            {#snippet body()}
              <StepDetails
                step={viewedStage}
                {run}
                {journal}
                editable={viewedIndex === currentIndex && run?.actions?.setSelection === true}
              />
            {/snippet}
          </StageCard>
        {/if}
      </section>
    {:else if currentGate && !run?.redacted}
      <RunProgress
        stages={[{}]}
        current={0}
        progress={elapsed}
        label={localize('FABRICATE.App.Journal.Progress.Label')}
      />
    {/if}

    {#if !workpiece && currentGate && viewedIsCurrent && run?.lifecycleContract !== 'current' && !run?.pauseState}<TimeRemainingBox
        availableAt={currentGate.availableAt}
        hintKey={run?.isFinalStep
          ? 'FABRICATE.App.Journal.TimeRemaining.WhenPassedFinal'
          : undefined}
        {services}
        {now}
      />{/if}

    <GatheringYieldPreview {run} {gatheringYield} {services} />

    {#snippet futureInputs()}<StageFutureInputs stage={viewedStage} />{/snippet}

    {#snippet craftingPreview()}<CraftingYieldPreview
        {craftingYield}
        current={viewedIsCurrent}
      />{/snippet}

    {#if viewedIsCurrent && !workpiece}<RunSummary
        {run}
        stage={viewedStage}
        gate={summaryGate}
        {gatheringYield}
        {resolutionModeLabel}
        {confirmedNoCheck}
        {readyAtLabel}
        {now}
      />{/if}
    <ThisRun {run} {services} />
    {#if run?.actions?.disabledReason !== 'unsupportedLifecycle'}
      <Callout tone="neutral" text={guidance} data-journal-guidance />
    {/if}
  {/if}
  {#if creditFor(run?.id)}<GcBlocks blocks={creditFor(run.id)} />{/if}
</article>

<style>
  .journal-detail {
    display: grid;
    gap: var(--fab-space-4);
    min-width: 0;
    padding: var(--fab-space-4) var(--fab-space-6);
  }
  /* The controls and the state notice are ONE block: a tighter gap than the article's, so
     the sentence explaining a refusal reads as part of the controls it refuses. */
  .journal-detail-state {
    display: grid;
    gap: var(--fab-space-2);
  }
  .journal-detail-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--fab-space-3);
  }
  .journal-detail-header :global([data-header-fact] + [data-header-fact]::before) {
    content: '·';
    margin-right: var(--fab-space-2);
  }
  .journal-detail-stages {
    display: grid;
    gap: var(--fab-space-3);
  }
</style>
