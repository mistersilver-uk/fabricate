<!-- Svelte 5 runes mode -->
<!--
  GatheringTaskDetail is the right column of the player gathering tab — the
  "selected task" inspector. It mirrors the right-context-menu idiom used
  elsewhere:
   - no task selected but tasks exist  -> "Select a gathering task" hint
   - no tasks at all in the environment -> "No available tasks" hint
   - a task selected -> the identity header (tile, name, and the pane's one primary,
     Attempt), the description, the success-chance bar or a Simple task's check card, a line per
     biome that helps or hinders its check, a
     Progressive task's award steps in the viewer's order, which Attempt sends, then the
     shared task requirements section (the same one shown inline when a row is expanded in the
     center column). While a finished run of the task here owes the character a pick, a notice
     under the header opens that run in the Journal.

  It also carries a lazily-loaded "What you might find" section for the selected task.
-->
<script>
  import { untrack } from 'svelte';
  import { DEFAULT_GATHERING_TASK_IMG } from '../../../../gatheringImageDefaults.js';
  import PlayerDetailHeader from '../PlayerDetailHeader.svelte';
  import { isGameMaster, localize } from '../../util/foundryBridge.js';
  import { withRollPromptOrigin } from '../../util/rollPromptOrigin.js';
  import { formatAuthoredDuration, formatRespawnDuration } from '../../util/formatDuration.js';
  import { describeBlockedReasons, misconfigurationRules } from './gatheringBlockedReasons.js';
  import { descriptionOrDefault } from '../../util/gatheringFormat.js';
  import Chip from '../../components/Chip.svelte';
  import InfoStrip from '../../components/InfoStrip.svelte';
  import Notice from '../../components/Notice.svelte';
  import { biomeTermFacts, biomeTermsLabel } from '../../util/biomeTermFacts.js';
  import GatheringTaskRequirements from './GatheringTaskRequirements.svelte';
  import GatheringTaskDrops from './GatheringTaskDrops.svelte';
  import ChanceBar from './ChanceBar.svelte';
  import GatheringTaskCheckCard from './GatheringTaskCheckCard.svelte';
  import GatheringTaskSteps from './GatheringTaskSteps.svelte';
  import GatheringRollSummary from './GatheringRollSummary.svelte';
  import { gatheringOutcomeView } from './gatheringOutcomeFacts.js';
  import { worldTimeAt } from '../../../presenters/worldTimeLabel.js';
  import { createGatheringStepOrder } from '../../stores/gatheringStepOrder.svelte.js';

  let {
    task = null,
    hasTasks = false,
    environmentId = '',
    onAttempt = null,
    busy = false,
    services = null,
    rememberedActorId = null,
    // A GM's refusal of this task as misconfigured, kept by the view for this selection, or null.
    refusedReasons = null,
    // The last attempt's outcome here, as the view's outcome store keeps it, or null.
    outcome = null,
  } = $props();

  const id = $derived(String(task?.id ?? ''));
  const name = $derived(String(task?.name ?? task?.label ?? ''));
  const description = $derived(String(task?.description ?? ''));
  const hasDescription = $derived(description !== '');
  const descriptionText = $derived(
    descriptionOrDefault(description, 'FABRICATE.App.Gathering.Detail.NoTaskDescription', localize)
  );
  const img = $derived(String(task?.img ?? ''));
  const attemptable = $derived(task?.attemptable === true);
  // The newest finished run of this task here that owes the character a pick and this client has
  // not settled; the notice shows while there is one.
  const pendingRunId = $derived(
    (Array.isArray(task?.awardPending?.runIds) ? task.awardPending.runIds : [])
      .map(String)
      .find((runId) => services?.journal?.awardChoiceSettled?.(runId) !== true) ?? ''
  );
  const awardPending = $derived(pendingRunId !== '');
  const openPendingRun = () =>
    services?.navigateToJournalRun?.(pendingRunId, rememberedActorId, 'gathering');

  const outcomeView = $derived(
    outcome && outcome.phase !== 'refused'
      ? gatheringOutcomeView(outcome, { localize, readyAt: worldTimeAt(services, localize) })
      : null
  );
  const openOutcomeRun = () =>
    services?.navigateToJournalRun?.(outcome?.runId, outcome?.actorId, 'gathering');
  // A blind attempt's outcome is the place's, not this task's: it marks neither ladder nor steps.
  const marks = $derived(outcome?.blind ? null : outcomeView);

  // A blocked task (not merely an in-flight `busy` attempt) gets a ban icon and a
  // visible reason, in the center-row callout vocabulary.
  const blocked = $derived(task != null && !attemptable);
  const blockedReasons = $derived(Array.isArray(task?.blockedReasons) ? task.blockedReasons : []);

  // Economy summary shown above the Attempt button: the per-task stamina cost
  // against the actor's pool, and/or the remaining node count. Each is present
  // only when the active system enables that limitation (the runtime supplies
  // task.rich.{stamina,nodes}); both appear when both flags are on.
  const staminaCost = $derived(task?.rich?.stamina?.cost ?? null);
  // The wait a timed task takes, in the words the Journal states a run's required time in.
  const durationText = $derived(formatAuthoredDuration(task?.duration?.seconds ?? 0, { localize }));
  const staminaState = $derived(task?.rich?.stamina?.state ?? null);
  const richNodes = $derived(task?.rich?.nodes ?? null);
  const nodeCount = $derived(
    richNodes && richNodes.current != null && richNodes.max != null
      ? `${richNodes.current}/${richNodes.max}`
      : null
  );
  const nodeDepleted = $derived(richNodes != null && richNodes.available === false);
  // A `nonRegenerating` pool that has hit 0 is exhausted for good: the runtime
  // surfaces this as a derived `permanentlyExhausted` flag. Show the permanent
  // copy instead of the "replenishes over time" message and suppress the
  // respawn-ETA block (already null for non-overTime policies).
  const nodeExhausted = $derived(richNodes?.permanentlyExhausted === true);
  // A `nonRegenerating` pool never replenishes, so surface a plain permanence line
  // ("This resource will not replenish.") BEFORE exhaustion (current > 0). The count
  // is already shown on the NodesAvailable line above, so this copy does not repeat
  // it. At current <= 0 the exhausted callout shows the distinct exhausted permanence
  // copy instead (no respawn ETA), via the depleted callout's `is-depleted` treatment.
  const nodeNonRegenerating = $derived(richNodes?.nonRegenerating === true);
  const nodeScarcePermanentText = $derived(
    nodeNonRegenerating ? localize('FABRICATE.App.Gathering.Detail.NodeScarcePermanent') : ''
  );
  // Per-region node respawn ETA (canvas gathering-task region): the engine surfaces
  // `rich.nodes.respawnEta = { nextWorldTime, secondsUntil }` only for a placed
  // interactable whose node is under cap. Format `secondsUntil` into a calendar-aware
  // human duration for the {duration}-interpolated lang key.
  const respawnSecondsUntil = $derived(
    richNodes?.respawnEta?.secondsUntil != null ? Number(richNodes.respawnEta.secondsUntil) : null
  );
  const respawnDuration = $derived(
    respawnSecondsUntil != null
      ? formatRespawnDuration(
          respawnSecondsUntil,
          globalThis.game?.time?.calendar ?? null,
          localize
        )
      : ''
  );
  const respawnEtaText = $derived(
    respawnDuration !== ''
      ? localize('FABRICATE.App.Gathering.Detail.NodeRespawnEta', { duration: respawnDuration })
      : ''
  );
  // A misconfigured task is refused only on Attempt, so a GM's kept refusal of this task lists its
  // failing rules under the reason; a player keeps the notification's short reason.
  const shownReasons = $derived(blocked ? blockedReasons : (refusedReasons ?? []));
  const rules = $derived(
    blocked || !isGameMaster() ? [] : misconfigurationRules(refusedReasons, localize)
  );
  const showReason = $derived(blocked || rules.length > 0);
  const blockReason = $derived(showReason ? describeBlockedReasons(shownReasons, localize) : '');
  // A disabled Attempt keeps its visible label as its name; the reason is visible text it is described by.
  const uid = $props.id();
  const reasonId = `${uid}-attempt-reason`;
  const attemptProps = $derived({
    class: 'gathering-task-detail-attempt',
    'data-gathering-attempt': '',
    'data-gathering-attempt-blocked': blocked ? 'true' : 'false',
    title: blocked ? blockReason : undefined,
    'aria-describedby': showReason ? reasonId : undefined,
  });

  // Lazily resolve the per-drop "What you might find" breakdown for the selected
  // task only (it personalizes chances to the selected actor + current
  // conditions, so it is fetched on demand, not baked into the listing). A
  // cancelled flag drops any stale response when the selection changes.
  let breakdown = $state(null);
  let dropsLoading = $state(false);
  // The third outcome of the lazy fetch. Clearing the breakdown on failure renders exactly what
  // "this task has no drops" renders, so a broken services call and an empty drop table would
  // be the same picture. This flag lets `GatheringTaskDrops` tell them apart.
  let dropsError = $state(false);

  // Prefer the fully personalized success chance from the loaded breakdown (it
  // folds in weather/time/biome AND the actor's character-ability modifiers);
  // fall back to the listing's condition-adjusted value while it loads.
  const successChance = $derived(
    breakdown && breakdown.successChance != null
      ? breakdown.successChance
      : (task?.successChance ?? null)
  );

  const stepOrder = createGatheringStepOrder({ task: () => task, services: () => services });
  // Each listing re-reads the stored orders; a pending move survives the seed.
  $effect(() => {
    void task;
    untrack(() => stepOrder.seed());
  });
  $effect(() => () => void stepOrder.flush());

  // Everything the start names is read at the press: the place, the task and the order the list
  // draws, which the view sends once its pending write lands; a refused write starts nothing.
  function handleAttempt(event) {
    if (!attemptable || busy) return;
    const order = stepOrder.startOrder();
    withRollPromptOrigin(event, () =>
      onAttempt?.({ environmentId, taskId: id, ...(order && { order }) })
    );
  }

  $effect(() => {
    const taskId = id;
    const envId = String(environmentId ?? '');
    void rememberedActorId;
    // A Simple or Routed task's outcomes ride on its row, so it fetches no drop breakdown.
    if (!taskId || task?.outcomes || typeof services?.getGatheringDropBreakdown !== 'function') {
      breakdown = null;
      dropsLoading = false;
      dropsError = false;
      return;
    }
    let cancelled = false;
    dropsLoading = true;
    dropsError = false;
    breakdown = null;
    Promise.resolve(
      services.getGatheringDropBreakdown({ environmentId: envId, taskId, rememberedActorId })
    )
      .then((result) => {
        if (cancelled) return;
        breakdown = result ?? null;
        dropsLoading = false;
        dropsError = false;
      })
      .catch(() => {
        if (cancelled) return;
        breakdown = null;
        dropsLoading = false;
        // Surfaced rather than swallowed. What the player is owed here is the fact that the
        // figures could not be worked out, which is a different sentence from "there is
        // nothing to find".
        dropsError = true;
      });
    return () => {
      cancelled = true;
    };
  });
  // Each placed biome's fact line, never its expression; an opaque row carries none.
  const biomeFacts = $derived(biomeTermFacts(task?.biomeTerms));
</script>

{#if task == null && outcomeView}
  <!-- An opaque place's attempt names no task: its outcome stands in the column alone. -->
  <div class="gathering-task-detail" data-gathering-task-detail-state="outcome">
    <GatheringRollSummary view={outcomeView} onOpenJournal={openOutcomeRun} />
  </div>
{:else if task == null}
  <div
    class="gathering-task-detail-state"
    data-gathering-task-detail-state={hasTasks ? 'empty' : 'none'}
  >
    <i class={`fas ${hasTasks ? 'fa-hand-pointer' : 'fa-list'}`} aria-hidden="true"></i>
    <p>
      {localize(
        hasTasks
          ? 'FABRICATE.App.Gathering.Detail.SelectTaskHint'
          : 'FABRICATE.App.Gathering.Detail.NoAvailableTasks'
      )}
    </p>
  </div>
{:else}
  <section
    class="gathering-task-detail"
    aria-label={name || localize('FABRICATE.App.Gathering.Detail.TaskInspectorLabel')}
    data-gathering-task-detail
    data-detail-task-id={String(task?.id ?? '')}
  >
    <PlayerDetailHeader
      {name}
      art={img || DEFAULT_GATHERING_TASK_IMG}
      primaryLabel={localize(
        busy
          ? 'FABRICATE.App.Gathering.Detail.AttemptBusy'
          : 'FABRICATE.App.Gathering.Detail.Attempt'
      )}
      primaryIcon={busy ? 'fas fa-spinner fa-spin' : blocked ? 'fa-solid fa-ban' : ''}
      primaryDisabled={!attemptable}
      primaryBusy={busy}
      primaryProps={attemptProps}
      onclick={handleAttempt}
    />
    <GatheringRollSummary view={outcomeView} onOpenJournal={openOutcomeRun} />
    {#if showReason}
      <div
        id={reasonId}
        data-gathering-attempt-reason
        data-gathering-misconfiguration={rules.length > 0 ? '' : undefined}
      >
        <Notice
          tone="warning"
          icon="fa-solid fa-ban"
          title={blockReason}
          detail={rules.join(' ')}
        />
      </div>
    {/if}

    {#if awardPending}
      <Notice
        tone="info"
        title={localize('FABRICATE.App.Crafting.Run.AwardPending')}
        detail={localize('FABRICATE.App.Crafting.Run.AwardPendingDetail')}
        action={{
          label: localize('FABRICATE.App.Crafting.Run.OpenJournal'),
          onClick: openPendingRun,
        }}
        data-gathering-award-pending=""
      />
    {/if}

    <p class="gathering-task-detail-description" class:is-fallback={!hasDescription}>
      {descriptionText}
    </p>

    {#if staminaCost != null || nodeCount != null || durationText !== ''}
      <div class="gathering-task-detail-economy" data-gathering-economy-summary>
        {#if staminaCost != null}
          <span class="gathering-economy-line" data-gathering-stamina-cost>
            <i class="fas fa-bolt" aria-hidden="true"></i>
            <span>
              {#if staminaState && staminaState.current != null && staminaState.max != null}
                {localize('FABRICATE.App.Gathering.Detail.StaminaCostWithPool', {
                  cost: staminaCost,
                  current: staminaState.current,
                  max: staminaState.max,
                })}
              {:else}
                {localize('FABRICATE.App.Gathering.Detail.StaminaCostOnly', { cost: staminaCost })}
              {/if}
            </span>
          </span>
        {/if}
        {#if nodeCount != null}
          <span
            class="gathering-economy-line"
            class:is-depleted={nodeDepleted}
            data-gathering-node-count
          >
            <i class="fas fa-mountain" aria-hidden="true"></i>
            <span
              >{localize('FABRICATE.App.Gathering.Detail.NodesAvailable', {
                count: nodeCount,
              })}</span
            >
            {#if nodeDepleted}
              <Chip density="inspector" tone="warning"
                >{localize('FABRICATE.App.Gathering.Detail.Callout.NodeDepleted')}</Chip
              >
            {/if}
          </span>
        {/if}
        {#if durationText !== ''}
          <span class="gathering-economy-line" data-gathering-duration>
            <i class="fas fa-hourglass-half" aria-hidden="true"></i>
            <span
              >{localize('FABRICATE.App.Gathering.Detail.Duration', {
                duration: durationText,
              })}</span
            >
          </span>
        {/if}
      </div>
    {/if}

    {#if nodeDepleted}
      <!--
        Player-facing depleted banner for a token-scoped node.

        A non-blocking `Notice` rather than a `Callout`, because the role decides: this banner is
        a `role="status"` region, `Callout` emits `role="note"` or nothing and cannot express a
        live status region, while `Notice` renders `role="status"` with `aria-live="polite"`
        whenever `blocking` is unset. The tone is carried by more than colour — the glyph and
        the title ink move with it.

        The respawn ETA is the `detail` line, the second line `Notice` draws under the title.
        `Notice` exposes its two hook pairs on the root alone, so there is no separate
        `data-gathering-node-respawn-eta` hook; tests read the detail line's text.
      -->
      <Notice
        tone="warning"
        icon="fas fa-mountain-sun"
        title={nodeExhausted
          ? localize('FABRICATE.App.Gathering.Detail.NodeExhaustedPermanent')
          : localize('FABRICATE.App.Gathering.Detail.NodeDepletedRespawns')}
        detail={nodeExhausted ? '' : respawnEtaText}
        data-gathering-node-depleted=""
      />
    {:else if nodeNonRegenerating && nodeScarcePermanentText !== ''}
      <!--
        Permanence banner for a nonRegenerating pool BEFORE exhaustion (current > 0).
        Distinct from the regenerating "replenishes over time" copy: this resource will
        never replenish. The remaining count is already shown on the NodesAvailable
        line above, so this copy does not repeat it. `info`, not `warning`, which is the
        palette the rule it replaces painted.
      -->
      <Notice
        tone="info"
        icon="fas fa-mountain-sun"
        title={nodeScarcePermanentText}
        data-gathering-node-scarce=""
      />
    {/if}

    {#if successChance != null}
      <ChanceBar value={successChance} scale="success" />
    {:else if task?.check}
      <GatheringTaskCheckCard check={task.check} />
    {/if}
    {#if biomeFacts.length > 0}
      <InfoStrip label={biomeTermsLabel()} facts={biomeFacts} data-gathering-biome-terms="" />
    {/if}

    <GatheringTaskRequirements {task} />

    <GatheringTaskSteps order={stepOrder} {task} {busy} states={marks?.stepStates} />

    <GatheringTaskDrops
      {breakdown}
      reachedId={marks?.reachedId ?? null}
      loading={dropsLoading}
      error={dropsError}
      outcomes={task?.outcomes ?? null}
      rolls={task?.check?.rolls === true}
      failureYields={task?.failureYields ?? []}
      choicesVeiled={task?.choicesVeiled === true}
    />
  </section>
{/if}

<style>
  .gathering-task-detail-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--fab-space-3);
    height: 100%;
    padding: var(--fab-space-4);
    box-sizing: border-box;
    text-align: center;
    color: var(--fab-text-muted);
  }

  .gathering-task-detail-state i {
    font-size: 32px;
  }

  .gathering-task-detail-state p {
    margin: 0;
    font-size: 14px;
  }

  .gathering-task-detail {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    height: 100%;
    min-height: 0;
    padding: var(--fab-space-3);
    box-sizing: border-box;
    overflow-y: auto;
    color: var(--fab-text);
  }

  /* The header grows along its own row; in this column it must not take the free height. */
  .gathering-task-detail > :global(.player-detail-header) {
    flex: none;
  }

  .gathering-task-detail-description {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--fab-text);
  }

  /* Placeholder shown when a task has no authored description. */
  .gathering-task-detail-description.is-fallback {
    font-style: italic;
    color: var(--fab-text-muted);
  }

  /* Economy summary (stamina cost vs pool / node count / wait) above the success-chance bar. */
  .gathering-task-detail-economy {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .gathering-economy-line {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .gathering-economy-line.is-depleted {
    color: var(--fab-warning-text);
  }
</style>
