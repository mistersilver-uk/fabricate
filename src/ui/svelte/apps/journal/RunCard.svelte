<!-- Svelte 5 runes mode -->
<!--
  RunCard renders one active run in the left column as a selectable ListRow (issue 1778): a 30px
  mark, the ellipsised name with its bolt and status chips as badges, the subtitle and step as
  meta, and the world-time countdown and progress as the aside beneath the row's one button.

  Countdown + progress are world-time driven (no wall-clock interval): `now` is
  the store's reactive world time, recomputed on the `updateWorldTime` tick, so
  `formatDurationHMS(availableAt - now)` and the progress fraction update when
  game time advances. Selection is the button's own aria-pressed, which ListRow draws.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import { statusChipTone } from '../../util/statusChipTone.js';
  import Chip from '../../components/Chip.svelte';
  import RunProgress from '../../components/RunProgress.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import { runAttentionPresentation, runStatusPresentation } from './journalRunStatus.js';
  import { formatDurationHMS } from '../../util/formatDuration.js';
  import { worldTimeLabel } from '../../../presenters/worldTimeLabel.js';
  import { runStageAnchor } from '../../../presenters/runStageAnchor.js';

  const DEFAULT_RUN_IMAGE = 'icons/svg/item-bag.svg';

  let { run = null, selected = false, onSelect = null, now = 0, services = null } = $props();

  const id = $derived(String(run?.id ?? ''));
  const title = $derived(String(run?.names?.title ?? ''));
  const subtitle = $derived(String(run?.names?.subtitle ?? ''));
  const img = $derived(String(run?.img ?? '') || DEFAULT_RUN_IMAGE);
  const status = $derived(String(run?.derivedStatus ?? 'inProgress'));
  const runStatus = $derived(runStatusPresentation(status));
  // What the run needs from the PLAYER, which its status cannot say: an unstarted stage reads
  // `inProgress` whether it is ready to begin or waiting on a choice nobody has made (M10).
  const attention = $derived(runAttentionPresentation(run, now));
  // A resting member's authored `data.label` is interpolated as authored, never lowercased.
  const attentionText = $derived.by(() => {
    if (!attention) return '';
    return localize(attention.labelKey, attention.data);
  });
  // A resting workpiece reads when it is ready in place of its session count, which stays when
  // the calendar gives no time.
  const rest = $derived(run?.iterative?.rest ?? null);
  const stepLabel = $derived.by(() => {
    const when = rest
      ? worldTimeLabel(services?.getWorldTimeComponents?.(rest.readyAt) ?? null, { localize })
      : '';
    if (!when) return String(run?.stepLabel ?? '');
    const count = run.iterative.progress?.stages?.length ?? 1;
    if (count < 2)
      return localize('FABRICATE.App.Journal.Iterative.StepLabel.ReadySingle', { when });
    const index = (run.iterative.focusStepIndex ?? 0) + 1;
    return localize('FABRICATE.App.Journal.Iterative.StepLabel.Ready', { index, count, when });
  });
  // On the final step the run finishes rather than continuing, so the matured
  // countdown mirrors the detail button's "finish" wording.
  const isFinalStep = $derived(run?.isFinalStep === true);
  // GM-only: this row names the task an in-flight BLIND gathering run will yield,
  // which the acting player cannot see (issue 901). The projection only ever sets
  // it for a GM viewer, so no player-facing branch depends on it.
  const blindSecretPreview = $derived(run?.blindSecretPreview === true);
  // The projection answers this from the world-time scan's own eligibility (issue 1644).
  const completesAsTimePasses = $derived(run?.completesAsTimePasses === true);
  const boltLabel = localize('FABRICATE.App.Journal.WorldClock.FinishesStageAsTimePasses');

  const availableAt = $derived(Number(run?.timeGate?.availableAt));
  const requiredSeconds = $derived(Number(run?.timeGate?.requiredSeconds));
  const hasGate = $derived(run?.timeGate?.availableAt != null && Number.isFinite(availableAt));
  const paused = $derived(Boolean(run?.pauseState));
  const remainingSeconds = $derived(
    paused ? Math.max(0, Number(run.pauseState.remainingSeconds) || 0) : availableAt - now
  );
  const isReady = $derived(!paused && hasGate && availableAt <= now);
  const remaining = $derived(hasGate ? formatDurationHMS(remainingSeconds) : '');

  // Progress fraction across the current step's time gate, clamped 0..1. Only meaningful when
  // the gate carries a positive required-seconds budget. It is derived from the SAME
  // `remainingSeconds` the countdown beside it prints, so the two cannot disagree: a resume
  // re-anchors `availableAt` past the paused span, while `initiatedAt` never moves, so reading
  // elapsed wall time pegged the bar full on a run still counting down (issue 1648).
  const progress = $derived.by(() => {
    if (!hasGate || !(requiredSeconds > 0)) return null;
    return Math.max(0, Math.min(1, (requiredSeconds - remainingSeconds) / requiredSeconds));
  });
  const progressPercent = $derived(progress === null ? 0 : Math.round(progress * 100));
  // THE RAIL SURVIVES A STAGE THAT HAS NOT BEGUN (issue 1648, M18). A multi-step run between
  // its stages has no `timeGate`, and suppressing the whole timing block on that predicate took
  // the bar away with the countdown — so the one thing on the card that says how far through
  // the run is disappeared exactly when the badge stopped distinguishing it from a run counting
  // down (D-029). The rail reads COMPLETED STAGES OVER TOTAL, which is the reading it already
  // gives: `RunProgress` fills every track before `current`, and the current stage's own track
  // is the fraction of its clock, which for an unbegun stage is honestly zero.
  //
  // Scoped to runs that have a stage SEQUENCE. Gathering and salvage project `steps: []`, and a
  // single-stage craft is the same lone empty track asserting 0% where progress has no meaning —
  // M18 asked for the multi-step rail only (issue 1648, UX2-6).
  //
  // An iterative workpiece's rail is its own per-step progress, the focus step's track filled
  // toward its goal, whatever its clock is doing (issue 3011).
  const workpiece = $derived(run?.iterative?.progress ?? null);
  const stages = $derived(workpiece?.stages ?? (Array.isArray(run?.steps) ? run.steps : []));
  const showsStageRail = $derived((workpiece !== null || !hasGate) && stages.length > 1);
  const closed = $derived(
    ['succeeded', 'failed', 'cancelled'].includes(run?.derivedStatus ?? run?.status)
  );
  // What the tracks draw, in one number for the `data-run-progress` hook: the stage rail reports
  // completed stages over total and a gated run keeps its clock fraction (issue 1648, UX2-5).
  const currentStageIndex = $derived(
    !workpiece && closed
      ? runStageAnchor(run)
      : Math.max(0, Number(workpiece ? workpiece.current : run?.stepIndex) || 0)
  );
  const railPercent = $derived(workpiece ? Math.round(workpiece.percent ?? 0) : progressPercent);
  const filledStages = $derived(
    stages.filter(
      (stage, index) =>
        index < currentStageIndex || ['done', 'succeeded'].includes(stage?.status ?? '')
    ).length
  );
  // A workpiece's tracks are drawn at their own fills, so its value is their mean: a done or
  // passed stage counts whole, the focus step its goal fraction and a later one nothing.
  const workpiecePercent = $derived(
    Math.round(
      stages.reduce((total, stage, index) => {
        const done =
          index < currentStageIndex || ['done', 'succeeded'].includes(stage?.status ?? '');
        return total + (done ? 100 : index === currentStageIndex ? railPercent : 0);
      }, 0) / Math.max(1, stages.length)
    )
  );
  const accessiblePercent = $derived(
    showsStageRail && stages.length > 0
      ? workpiece
        ? workpiecePercent
        : Math.round((filledStages / stages.length) * 100)
      : progressPercent
  );

  // A countdown needs a deadline. An unbegun stage has none, and `Left: None` is the string a
  // MATURED wait prints, so the row shows its rail and says nothing about time (U3's defect on
  // the Active surface). What it is waiting for is the attention chip's job.
  const showsTiming = $derived(hasGate || showsStageRail);

  // The control's name is the visible name, then every state the row only draws (issue 1778).
  const accessibleName = $derived(
    [
      title,
      completesAsTimePasses && boltLabel,
      localize(runStatus.labelKey),
      attention && attentionText,
      blindSecretPreview && localize('FABRICATE.App.Journal.BlindSecret.Badge'),
    ]
      .filter(Boolean)
      .join(', ')
  );

  function activate() {
    if (id) onSelect?.(run);
  }
</script>

{#snippet heading()}
  <span class="journal-run-card-heading">
    {#if completesAsTimePasses}
      <span
        class="journal-run-card-bolt"
        role="img"
        aria-label={boltLabel}
        data-tooltip={boltLabel}
        data-run-completes-as-time-passes><i class="fas fa-bolt" aria-hidden="true"></i></span
      >
    {/if}
    <Chip
      class="journal-run-status"
      density="list"
      tone={statusChipTone(runStatus.tone)}
      icon={`fas ${runStatus.icon}`}
      data-run-status={status}>{localize(runStatus.labelKey)}</Chip
    >
    {#if attention}
      <Chip
        class="journal-run-attention"
        density="list"
        tone={statusChipTone(attention.tone)}
        icon={`fas ${attention.icon}`}
        data-run-attention={attention.kind}>{attentionText}</Chip
      >
    {/if}
    {#if blindSecretPreview}
      <span
        class="journal-run-card-secret"
        data-run-secret-preview="true"
        title={localize('FABRICATE.App.Journal.BlindSecret.Title')}
      >
        <i class="fas fa-eye-slash" aria-hidden="true"></i>
        {localize('FABRICATE.App.Journal.BlindSecret.Badge')}
      </span>
    {/if}
  </span>
{/snippet}

{#snippet context()}
  <span class="journal-run-card-context">
    {#if subtitle !== ''}<span class="journal-run-card-subtitle">{subtitle}</span>{/if}
    {#if stepLabel !== ''}<span class="journal-run-card-step">{stepLabel}</span>{/if}
  </span>
{/snippet}

{#snippet timing()}
  <div class="journal-run-card-timing">
    {#if showsStageRail || (workpiece === null && progress !== null)}
      <div class="journal-run-card-progress" data-run-progress={accessiblePercent}>
        <RunProgress
          stages={stages.length > 0 ? stages : [{}]}
          current={currentStageIndex}
          progress={railPercent}
          ariaLabel={localize('FABRICATE.App.Journal.Progress.Label')}
        />
      </div>
    {/if}
    {#if hasGate}
      <div class="journal-run-card-countdown" data-run-countdown>
        <i class="fas fa-clock" aria-hidden="true"></i>
        {#if isReady}
          <span
            >{localize(
              isFinalStep
                ? 'FABRICATE.App.Journal.Countdown.ReadyToFinish'
                : 'FABRICATE.App.Journal.Countdown.ReadyToContinue'
            )}</span
          >
        {:else}
          <span>{localize('FABRICATE.App.Journal.Countdown.Remaining', { time: remaining })}</span>
        {/if}
      </div>
    {/if}
  </div>
{/snippet}

<ListRow
  name={title}
  art={img}
  markSize={30}
  truncateName
  {selected}
  onOpen={activate}
  openProps={{
    class: ['journal-run-card', { 'is-selected': selected }],
    'data-run-id': id,
    'data-run-type': run?.runType ?? '',
    'data-run-status': status,
    'data-selected': selected ? 'true' : 'false',
    'aria-label': accessibleName,
  }}
  badges={heading}
  meta={subtitle !== '' || stepLabel !== '' ? context : undefined}
  aside={showsTiming ? timing : undefined}
/>

<style>
  .journal-run-card-heading,
  .journal-run-card-context,
  .journal-run-card-timing {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: var(--fab-space-2);
  }

  .journal-run-card-subtitle,
  .journal-run-card-step {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 10.5px;
    color: var(--fab-text-muted);
  }

  .journal-run-card-context > :last-child:not(:first-child)::before {
    content: '·';
    margin-right: var(--fab-space-2);
  }

  /* THE ROW'S STATUS CHIP holds its width (issue 1506). The retired journal status pill declared
     `flex: 0 0 auto` on itself; the shared chip declares no flex at all, because POSITION is the
     caller's and geometry is the primitive's — the rule its own `density` note states. So the one
     property that was doing work here is restated here, where the row that squeezes it lives. */
  .journal-run-card-heading :global(.journal-run-status),
  .journal-run-card-heading :global(.journal-run-attention) {
    flex: 0 0 auto;
  }

  .journal-run-card-step {
    font-size: 10.5px;
  }

  /* The specimen's mark: 10px, accent, before the status chip. */
  .journal-run-card-bolt {
    flex: 0 0 auto;
    color: var(--fab-accent);
    font-size: 10px;
    line-height: 1;
  }

  /* GM secret preview marker. Deliberately styled as a warning-toned chip rather
     than a neutral one so a GM cannot mistake it for something the player sees. */
  .journal-run-card-secret {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
    padding: 1px var(--fab-space-chip);
    border: 1px solid var(--fab-warning);
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    color: var(--fab-warning);
    white-space: nowrap;
  }

  .journal-run-card-countdown {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    font-family: var(--fab-font-mono);
    font-size: 10px;
    font-weight: 500;
    color: var(--fab-text);
    white-space: nowrap;
  }

  .journal-run-card-countdown i {
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  /* Width only: the roles are `StageBars`' own, a named group of stage progress bars. */
  .journal-run-card-progress {
    min-width: 56px;
    flex: 1 1 auto;
  }
</style>
