<!-- Svelte 5 runes mode -->
<!-- The current stage's Time and Check summary cards, beneath a live run's stages. -->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import { formatAuthoredDuration, formatDurationHMS } from '../../util/formatDuration.js';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import FactRow from '../../components/FactRow.svelte';
  import { formatRoll, numberOrNaN } from './runDetailPresentation.js';

  let {
    run = null,
    stage = null,
    gate = null,
    gatheringYield = null,
    resolutionModeLabel = '',
    confirmedNoCheck = false,
    readyAtLabel = '',
    now = 0,
  } = $props();

  const requiredSeconds = $derived(
    Number(gate?.requiredSeconds ?? stage?.detail?.requiredSeconds) || 0
  );
  const availableAt = $derived(Number(gate?.availableAt));
  // An unstarted stage holds no `timeGate`: read `run.stageStart`, the STAGE fact, not `actions.atStageStart`.
  const notStarted = $derived(run?.stageStart?.required === true);
  const remainingTime = $derived.by(() => {
    const pausedRemaining = numberOrNaN(run?.pauseState?.remainingSeconds);
    if (Number.isFinite(pausedRemaining)) return formatDurationHMS(pausedRemaining, localize);
    if (Number.isFinite(availableAt) && availableAt > now)
      return formatDurationHMS(availableAt - now, localize);
    return localize(
      notStarted ? 'FABRICATE.App.Journal.Summary.NotStarted' : 'FABRICATE.App.Journal.Summary.None'
    );
  });
  const checkLabel = $derived(
    String(
      stage?.detail?.checkLabel ??
        (['d100', 'routed'].includes(gatheringYield?.mode) || gatheringYield?.rolled
          ? resolutionModeLabel
          : '')
    )
  );
  const checkOutcome = $derived(
    stage?.lastCheckResult
      ? formatRoll(stage.lastCheckResult, localize)
      : gatheringYield?.roll != null
        ? String(gatheringYield.roll)
        : ''
  );
</script>

<div class="journal-detail-summary" data-journal-summary>
  <InspectorCard class="journal-summary-card" data-journal-summary-card="time">
    <div class="journal-summary-heading">
      <Medallion size={26} icon="fas fa-clock" />
      <h3><Kicker as="span" size="9">{localize('FABRICATE.App.Journal.Summary.Time')}</Kicker></h3>
    </div>
    <FactRow
      icon="fa-clock"
      label={localize('FABRICATE.App.Journal.Summary.Needs')}
      value={requiredSeconds > 0
        ? formatAuthoredDuration(requiredSeconds, { localize })
        : run?.redacted === true && notStarted
          ? localize('FABRICATE.App.Journal.Summary.Hidden')
          : localize('FABRICATE.App.Journal.Summary.None')}
    />
    <FactRow
      icon="fa-hourglass-half"
      label={localize('FABRICATE.App.Journal.Summary.Left')}
      value={remainingTime}
    />
    {#if readyAtLabel}<FactRow
        icon="fa-calendar"
        label={localize('FABRICATE.App.Journal.Summary.ReadyAt')}
        value={readyAtLabel}
      />{/if}
  </InspectorCard>
  <InspectorCard class="journal-summary-card" data-journal-summary-card="check">
    <div class="journal-summary-heading">
      <Medallion size={26} icon={checkLabel ? 'fas fa-dice-d20' : 'fas fa-wand-magic-sparkles'} />
      <h3>
        <Kicker as="span" size="9"
          >{localize(
            confirmedNoCheck
              ? 'FABRICATE.App.Journal.Summary.NoCheck'
              : 'FABRICATE.App.Journal.Summary.Check'
          )}</Kicker
        >
      </h3>
    </div>
    <FactRow
      icon={checkLabel ? 'fa-dice-d20' : 'fa-circle-check'}
      label={localize(
        confirmedNoCheck
          ? 'FABRICATE.App.Journal.Summary.NothingToRoll'
          : 'FABRICATE.App.Journal.Summary.DecidedBy'
      )}
      value={checkLabel ||
        localize(
          confirmedNoCheck
            ? 'FABRICATE.App.Journal.Summary.SimplyCompletes'
            : 'FABRICATE.App.Journal.Summary.CheckUnavailable'
        )}
    />
    {#if checkOutcome}<FactRow
        icon="fa-check"
        label={localize('FABRICATE.App.Journal.Summary.Outcome')}
        value={checkOutcome}
      />{/if}
  </InspectorCard>
</div>

<style>
  .journal-detail-summary {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--fab-space-3);
  }
  .journal-detail-summary :global(.journal-summary-card) {
    min-width: 0;
  }
  .journal-detail-summary h3 {
    margin: 0 0 var(--fab-space-1);
  }
</style>
