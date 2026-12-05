<!-- Svelte 5 runes mode -->
<!--
  The Preview's step card: the step's title and status, its goal as one row of rule chips per end
  kind, what it would produce and what it has used up, Start with its note and refusal, the step's
  counters and statuses, then the running or the ended face, and the actions the step has taken on
  every face.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `model` | `iterativePreviewModel` output | required | The dry run as the step card reads it. |
  | `pendingActionId` | string \| `null` | `null` | The action whose Roll is awaited: its card is busy, and every other control is disabled. |
  | `mode` | `'roll'` \| `'choose'` | `'roll'` | How a checked press decides its check; in Choose each press asks for its own outcome. |
  | `attemptsScope` | string | `''` | Names the dry run and step the attempts belong to, so their page resets with them. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Callbacks:
  - `onStart()`, `onPress(actionId, { outcomeId })` and `onNext()` — the step start, a press, at the
    outcome it chose in Choose mode (`null` otherwise), and the next step.
  - `onMode(mode)` — the check's mode.
  - `onCircumstance(id)` — the next session's circumstance, picked in the head while running.

  Invariants:
  - The outcome chooser's state (`choosing`, `lastOpened`) lives here and is bound into
    `PreviewActionsSection`, so it keeps its lifetime across running, ended, Next and running again,
    and it is cleared whenever the step is not running — pinned by
    `tests/components/recipe-preview-iterative-chooser-mounted.test.js`.
  - The Start button, and the faces' own focus wrappers, keep their `data-iterative-preview-*` hooks,
    which `previewFocus.js` reads.
  - A goal chip's glyph is `aria-hidden`, and its visually hidden words read "{counter}, now
    {value}, {rule}, holds now" (or "not yet") — pinned by
    `tests/components/recipe-preview-iterative-mounted.test.js`.
-->
<script>
  import Button from '../../../../../components/Button.svelte';
  import Chip from '../../../../../components/Chip.svelte';
  import DataTable from '../../../../../components/DataTable.svelte';
  import InfoStrip from '../../../../../components/InfoStrip.svelte';
  import InspectorCard from '../../../../../components/InspectorCard.svelte';
  import Kicker from '../../../../../components/Kicker.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import OutcomeLadder from '../../../../../components/OutcomeLadder.svelte';
  import Select from '../../../../../components/Select.svelte';
  import AttemptTable from '../../../../journal/iterative/AttemptTable.svelte';
  import WorkpieceStatusRow from '../../../../journal/iterative/WorkpieceStatusRow.svelte';
  import PreviewActionsSection from './PreviewActionsSection.svelte';
  import PreviewEndSection from './PreviewEndSection.svelte';

  let {
    model,
    pendingActionId = null,
    mode = 'roll',
    attemptsScope = '',
    text,
    onStart = () => {},
    onPress = () => {},
    onNext = () => {},
    onMode = () => {},
    onCircumstance = () => {},
  } = $props();

  const uid = $props.id();
  const noteId = `${uid}-start-note`;
  /** The card whose outcome chooser was asked for, and the one it last opened for. */
  let choosing = $state(null);
  let lastOpened = $state(null);

  const busy = $derived(pendingActionId !== null);
  const columns = $derived([
    {
      key: 'label',
      label: text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Counter', 'Counter'),
      rowHeader: true,
    },
    {
      key: 'value',
      label: text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Value', 'Value'),
      mono: true,
    },
    {
      key: 'bounds',
      label: text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.BoundsColumn', 'Bounds'),
    },
    {
      key: 'target',
      label: text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Target', 'Target'),
    },
    {
      key: 'players',
      label: text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Players', 'Players'),
    },
  ]);
  const produces = $derived(model.produces);

  // A chooser that is no longer on screen forgets its card, so it never reappears at the next run.
  $effect(() => {
    if (model.phase !== 'running') choosing = null;
  });
</script>

<InspectorCard data-iterative-preview-step-card="">
  {#snippet title()}{model.title}{/snippet}
  {#snippet trailing()}
    {#if model.phase === 'running' && model.circumstance}
      <Select
        size="inline"
        label={model.circumstance.label}
        options={model.circumstance.options}
        value={model.circumstance.value}
        onChange={onCircumstance}
        disabled={busy}
        triggerProps={{ 'data-iterative-preview-circumstance': '' }}
      />
    {/if}
    <Chip tone={model.status.tone} data-iterative-preview-status="">{model.status.label}</Chip>
  {/snippet}
  <div class="iterative-preview-step">
    {#if model.description}<p class="iterative-preview-step-description">
        {model.description}
      </p>{/if}
    <div class="iterative-preview-goal" role="group" aria-label={model.goal.ariaLabel}>
      {#each model.goal.ends as end (end.kind)}
        <div class="iterative-preview-goal-row" data-iterative-preview-goal={end.kind}>
          <Kicker as="span">{end.label}</Kicker>
          {#each end.rules as rule, index (index)}
            {#if index > 0}<span class="iterative-preview-goal-aside"
                ><span aria-hidden="true">{end.join}</span><span class="visually-hidden"
                  >, {end.join}</span
                ></span
              >{/if}
            <Chip tone={rule.tone} data-iterative-preview-goal-rule={rule.holds ? 'holds' : 'open'}>
              <i class={rule.icon} aria-hidden="true"></i>
              {#if rule.counter}{rule.counter}<span class="visually-hidden"
                  >, {model.goal.nowWord}</span
                >
                <span class="iterative-preview-goal-now">{rule.now}</span><span
                  class="visually-hidden">,</span
                >
                {rule.rule}{:else}{rule.text}{/if}<span class="visually-hidden">, {rule.state}</span
              >
            </Chip>
          {:else}
            <span class="iterative-preview-goal-aside">{end.none}</span>
          {/each}
        </div>
      {/each}
    </div>
    <OutcomeLadder
      label={produces.label}
      hint={produces.rows.length === 0 ? produces.empty : ''}
      tiers={produces.rows}
      reachedLabel={produces.reachedLabel}
      emptyTierText={produces.emptyTierText}
      successLabel={produces.successLabel}
      failureLabel={produces.failureLabel}
    />
    <InfoStrip
      ariaLabel={model.used.ariaLabel}
      facts={model.used.facts}
      data-iterative-preview-used={model.used.none ? 'none' : 'counted'}
    />
    {#if model.phase === 'ready'}
      <div class="iterative-preview-start">
        <Button
          role="primary"
          icon="fas fa-play"
          unavailable={model.start.disabled}
          disabled={busy}
          onclick={onStart}
          aria-describedby={noteId}
          data-iterative-preview-start="">{model.start.label}</Button
        >
        <span
          class="iterative-preview-start-note"
          id={noteId}
          data-iterative-preview-start-note={model.start.noteState}>{model.start.note}</span
        >
      </div>
      {#if model.start.refusal}
        <Notice
          tone="danger"
          title={model.start.refusal.title}
          detail={model.start.refusal.text}
          data-iterative-preview-last="refusal"
        />
      {/if}
    {/if}
    <DataTable
      {columns}
      rows={model.counters.rows}
      rowKey={(row) => row.counterId}
      heading={text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Counters', 'Counters')}
      rowData={(row) => ({ 'data-iterative-preview-counter': row.counterId })}
      empty={{ title: model.counters.empty }}
    />
    {#if model.statuses}<WorkpieceStatusRow statuses={model.statuses} />{/if}
    {#if model.phase === 'running'}
      <PreviewActionsSection
        last={model.last}
        cards={model.cards}
        checks={model.checks}
        fxKey={model.fxKey}
        noActions={model.noActions}
        {pendingActionId}
        {mode}
        bind:choosing
        bind:lastOpened
        {text}
        {onPress}
        {onMode}
      />
    {/if}
    {#if model.phase === 'ended' && model.end}
      <PreviewEndSection end={model.end} {onNext} />
    {/if}
    <AttemptTable
      attempts={model.attempts.rows}
      compacted={model.attempts.compacted}
      scope={attemptsScope}
      empty={text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.AttemptsEmpty',
        'No actions taken yet.'
      )}
    />
  </div>
</InspectorCard>

<style>
  .iterative-preview-step {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
  .iterative-preview-goal {
    display: grid;
    gap: var(--fab-space-2);
  }
  .iterative-preview-goal-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }
  .iterative-preview-goal-aside {
    font-size: 10.5px;
    color: var(--fab-text-muted);
  }
  .iterative-preview-goal-now {
    font-family: var(--fab-font-mono);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
  .iterative-preview-step-description {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
  }
  /* The fixed-copy Used up label keeps its own width beside a long total, so it never breaks onto two lines; it stays here because a shared `flex: none` on the strip label overflows user-authored labels. */
  .iterative-preview-step :global([data-iterative-preview-used] .fabricate-info-strip-label) {
    min-width: max-content;
  }
  .iterative-preview-start {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-3);
  }
  .iterative-preview-start-note {
    flex: 1 1 16rem;
    min-width: 0;
    font-size: 10.5px;
    line-height: 1.5;
    color: var(--fab-text-muted);
  }
</style>
