<!-- Svelte 5 runes mode -->
<!--
  The Preview's step card: the step's title and status, its goal as one row of rule chips per end
  kind, what it would produce, Start with its note and refusal, the step's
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
  import Callout from '../../../../../components/Callout.svelte';
  import Chip from '../../../../../components/Chip.svelte';
  import DataTable from '../../../../../components/DataTable.svelte';
  import { withRowData } from '../../../../../util/dataTableCells.js';
  import InspectorCard from '../../../../../components/InspectorCard.svelte';
  import Kicker from '../../../../../components/Kicker.svelte';
  import ListRow from '../../../../../components/ListRow.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import OutcomeLadder from '../../../../../components/OutcomeLadder.svelte';
  import Select from '../../../../../components/Select.svelte';
  import Well from '../../../../../components/Well.svelte';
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
    <Well class="iterative-preview-goal" role="group" aria-label={model.goal.ariaLabel}>
      {#each model.goal.ends as end (end.kind)}
        <div class="iterative-preview-goal-row" data-iterative-preview-goal={end.kind}>
          <span class="iterative-preview-goal-label"><Kicker as="span">{end.label}</Kicker></span>
          <div class="iterative-preview-goal-rules">
            {#each end.rules as rule, index (index)}
              {#if index > 0}<span class="iterative-preview-goal-aside"
                  ><span aria-hidden="true">{end.join}</span><span class="visually-hidden"
                    >, {end.join}</span
                  ></span
                >{/if}
              <Chip
                tone={rule.tone ?? ''}
                icon={rule.icon}
                truncate
                data-iterative-preview-goal-rule={rule.holds ? 'holds' : 'open'}
                >{#if rule.counter}{rule.counter}<span class="visually-hidden"
                    >, {model.goal.nowWord}</span
                  >
                  {rule.now}<span class="visually-hidden">,</span>
                  {rule.rule}{:else}{rule.text}{/if}<span class="visually-hidden"
                  >, {rule.state}</span
                ></Chip
              >
            {:else}
              <span class="iterative-preview-goal-aside">{end.none}</span>
            {/each}
          </div>
        </div>
      {/each}
      <div class="iterative-preview-goal-row" data-iterative-preview-goal-produces="">
        <span class="iterative-preview-goal-label"><Kicker as="span">{produces.label}</Kicker></span
        >
        <OutcomeLadder
          aria-label={produces.label}
          hint={produces.rows.length === 0 ? produces.empty : ''}
          tiers={produces.rows}
          reachedLabel={produces.reachedLabel}
          emptyTierText={produces.emptyTierText}
          successLabel={produces.successLabel}
          failureLabel={produces.failureLabel}
        >
          {#snippet yieldRow(item)}
            <ListRow
              name={item.name}
              art={item.art ?? item.img ?? ''}
              icon={item.icon || 'fas fa-box'}
              quantity={item.quantity ?? undefined}
              detail={item.detail ?? ''}
              truncateName
              data-outcome-yield=""
            />
          {/snippet}
        </OutcomeLadder>
      </div>
    </Well>
    {#if model.prerequisites?.warning}
      <Callout
        tone="warning"
        title={model.prerequisites.warning.title}
        text={model.prerequisites.warning.detail}
        data-iterative-preview-requirements-warning=""
      />
    {/if}
    {#if model.contributionsSkipped}
      <Callout
        tone="info"
        title={text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ContributionsSkipped',
          'Component counter contributions are not applied'
        )}
        text={text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ContributionsSkippedDetail',
          'The simulation treats the recipe as craftable with its ingredients met, so no component adds to or takes from a starting counter. Real crafts apply them.'
        )}
        data-iterative-preview-contributions-skipped=""
      />
    {/if}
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
      rows={withRowData(model.counters.rows, (row) => ({
        'data-iterative-preview-counter': row.counterId,
      }))}
      rowKey={(row) => row.counterId}
      heading={text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Counters', 'Counters')}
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
  /* The goal is a well (`:global()` because `Well` writes it): a label column, then each row's chips. */
  .iterative-preview-step > :global(.iterative-preview-goal) {
    display: grid;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
  }
  .iterative-preview-goal-row {
    display: grid;
    grid-template-columns: var(--iterative-preview-label-column) minmax(0, 1fr);
    gap: var(--fab-space-3);
    align-items: start;
    min-width: 0;
  }
  .iterative-preview-goal-label {
    padding-top: var(--fab-space-2);
  }
  .iterative-preview-goal-rules {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
  }
  .iterative-preview-goal-aside {
    font-size: 10.5px;
    font-weight: 500;
    color: var(--fab-text-muted);
  }
  .iterative-preview-step-description {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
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
