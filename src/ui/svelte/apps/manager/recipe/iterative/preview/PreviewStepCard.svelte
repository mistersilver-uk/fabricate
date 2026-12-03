<!-- Svelte 5 runes mode -->
<!--
  The Preview's step card: the step's title and status, its goal, what it would produce and what
  it has used up, then per face Start and its note, the step's counters and, when the library
  defines any, its active statuses, the latest press with the action cards, or the end with what it
  produces and Next, and the step's recent sessions on every face. A success that rests says so in
  the End's sub-line.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `model` | `iterativePreviewModel` output | required | The dry run as the step card reads it. |
  | `pendingActionId` | string \| `null` | `null` | The action whose Roll is awaited: its card is busy, and every other control is disabled. |
  | `mode` / `outcomeId` | `'roll'` \| `'choose'` / tier id | `'roll'` / `null` | How a checked press decides its check, and the chosen tier. |
  | `sessionsScope` | string | `''` | Names the dry run and step the sessions belong to, so their page resets with them. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Callbacks:
  - `onStart()`, `onPress(actionId)` and `onNext()` — the step start, a press and the next step.
  - `onMode(mode)` and `onOutcome(id)` — the check's mode and chosen tier.
  - `onCircumstance(id)` — the next session's circumstance, picked in the head while running.

  Invariants:
  - The Actions heading and the End notice take focus after a Start with no enabled card and after
    a step-ending press with no Next, so each sits in a wrapper with `tabindex="-1"` that declares
    `data-keyboard-focus`.
-->
<script>
  import Button from '../../../../../components/Button.svelte';
  import Chip from '../../../../../components/Chip.svelte';
  import DataTable from '../../../../../components/DataTable.svelte';
  import InfoStrip from '../../../../../components/InfoStrip.svelte';
  import InspectorCard from '../../../../../components/InspectorCard.svelte';
  import Kicker from '../../../../../components/Kicker.svelte';
  import ListRow from '../../../../../components/ListRow.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import OutcomeLadder from '../../../../../components/OutcomeLadder.svelte';
  import SegmentedControl from '../../../../../components/SegmentedControl.svelte';
  import Select from '../../../../../components/Select.svelte';
  import ActionCard from '../../../../journal/iterative/ActionCard.svelte';
  import SessionsTable from '../../../../journal/iterative/SessionsTable.svelte';
  import WorkpieceStatusRow from '../../../../journal/iterative/WorkpieceStatusRow.svelte';
  import PreviewLatestAttempt from './PreviewLatestAttempt.svelte';
  import PreviewMacroLines from './PreviewMacroLines.svelte';

  let {
    model,
    pendingActionId = null,
    mode = 'roll',
    outcomeId = null,
    sessionsScope = '',
    text,
    onStart = () => {},
    onPress = () => {},
    onNext = () => {},
    onMode = () => {},
    onOutcome = () => {},
    onCircumstance = () => {},
  } = $props();

  const uid = $props.id();
  const noteId = `${uid}-start-note`;
  /** The most tiers the outcome control draws as segments before it becomes a `Select`. */
  const MAX_SEGMENTS = 4;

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
  const facts = $derived(
    model.goal.facts.map(({ icon, label, value, kind }) => ({
      icon,
      label,
      value,
      props: { 'data-iterative-preview-goal': kind },
    }))
  );
  const produces = $derived(model.produces);
  const checks = $derived(model.checks);
  const modes = $derived((checks?.modes ?? []).map((option) => ({ ...option, disabled: busy })));
  const outcomes = $derived(
    (checks?.outcomes ?? []).map((option) => ({
      ...option,
      disabled: busy || mode !== 'choose',
    }))
  );

  function cardState({ actionId, card }) {
    if (busy) return pendingActionId === actionId ? 'busy' : 'disabled';
    return card.enabled ? 'ready' : 'disabled';
  }
  // Each card's state and label are settled here, not in the `{#each}`: a value the item computes
  // is a derived of that item, and a focused card the step's end removes blurs after it is gone.
  const cards = $derived(
    model.cards.map((entry) => {
      const state = cardState(entry);
      const label = state === 'busy' ? entry.ariaLabel.busy : entry.ariaLabel.ready;
      return { ...entry, state, ariaLabel: label };
    })
  );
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
    <InfoStrip ariaLabel={model.goal.ariaLabel} {facts} />
    <OutcomeLadder
      label={produces.label}
      hint={produces.tiers.length === 0 ? produces.empty : ''}
      tiers={produces.tiers}
      reachedId={produces.reachedId}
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
      <section class="iterative-preview-section">
        <Kicker as="span"
          >{text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.LastSession',
            'Last session'
          )}</Kicker
        >
        <PreviewLatestAttempt last={model.last} />
      </section>
      <section class="iterative-preview-section">
        <div class="iterative-preview-actions-row">
          <div
            class="iterative-preview-actions-heading"
            tabindex="-1"
            data-keyboard-focus="true"
            data-iterative-preview-actions=""
          >
            <Kicker as="span"
              >{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Actions', 'Actions')}</Kicker
            >
            {#if model.fxKey}<span class="iterative-preview-fx-key">{model.fxKey}</span>{/if}
          </div>
          {#if checks}
            <div class="iterative-preview-controls">
              <SegmentedControl
                ariaLabel={checks.modeLabel}
                options={modes}
                value={mode}
                onChange={onMode}
                optionDataAttr="data-iterative-preview-mode-option"
              />
              {#if checks.outcomes.length <= MAX_SEGMENTS}
                <SegmentedControl
                  ariaLabel={checks.outcomeLabel}
                  options={outcomes}
                  value={outcomeId}
                  onChange={onOutcome}
                  optionDataAttr="data-iterative-preview-outcome"
                />
              {:else}
                <Select
                  size="inline"
                  ariaLabel={checks.outcomeLabel}
                  options={checks.outcomes}
                  value={outcomeId}
                  onChange={onOutcome}
                  disabled={busy || mode !== 'choose'}
                  triggerProps={{ 'data-iterative-preview-outcome-select': '' }}
                />
              {/if}
            </div>
          {/if}
        </div>
        {#if model.noActions}
          <p class="iterative-preview-no-actions" data-iterative-preview-no-actions="">
            {model.noActions}
          </p>
        {/if}
        <div class="iterative-preview-cards">
          {#each cards as entry (entry.actionId)}
            <ActionCard
              card={entry.card}
              state={entry.state}
              note={entry.note}
              ariaLabel={entry.ariaLabel}
              effect={entry.effect}
              materials={entry.materials}
              onPress={(actionId) => onPress(actionId)}
            />
          {/each}
        </div>
      </section>
    {/if}
    {#if model.phase === 'ended' && model.end}
      <div
        class="iterative-preview-end"
        tabindex="-1"
        data-keyboard-focus="true"
        data-iterative-preview-end={model.end.kind}
      >
        <Notice
          tone={model.end.kind === 'success' ? 'success' : 'danger'}
          icon={model.end.kind === 'success' ? 'fas fa-flag-checkered' : 'fas fa-heart-crack'}
          title={model.end.title}
          detail={model.end.detail}
          data-iterative-preview-rest={model.end.rest ? '' : undefined}
        />
      </div>
      <p class="iterative-preview-produce">{model.end.produce}</p>
      {#if model.end.items.length > 0}
        <div class="iterative-preview-end-items" data-iterative-preview-end-items="">
          {#each model.end.items as item (item.id)}
            <ListRow
              name={item.text}
              art={item.img ?? ''}
              icon={item.glyph || 'fas fa-box'}
              quantity={item.quantity}
              detail={(item.members ?? []).map((member) => member.text).join(' · ')}
            />
          {/each}
        </div>
      {/if}
      <PreviewMacroLines lines={model.end.macros} />
      {#if model.end.next}
        <div class="iterative-preview-next">
          <Button
            role="primary"
            icon="fas fa-forward-step"
            onclick={onNext}
            data-iterative-preview-next="">{model.end.next.label}</Button
          >
        </div>
      {:else if model.end.finish}
        <p class="iterative-preview-finish">{model.end.finish}</p>
      {/if}
    {/if}
    <SessionsTable
      sessions={model.sessions.rows}
      compacted={model.sessions.compacted}
      scope={sessionsScope}
      heading={text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.SessionsHeading',
        'Recent sessions'
      )}
      empty={text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.SessionsEmpty',
        'No sessions yet.'
      )}
    />
  </div>
</InspectorCard>

<style>
  .iterative-preview-step,
  .iterative-preview-section {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
  .iterative-preview-section {
    gap: var(--fab-space-2);
  }
  .iterative-preview-step-description {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
  }
  .iterative-preview-start,
  .iterative-preview-actions-row {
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
  .iterative-preview-actions-heading {
    display: flex;
    flex: 1 1 16rem;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--fab-space-2);
    min-width: 0;
  }
  .iterative-preview-fx-key,
  .iterative-preview-finish {
    font-size: 10.5px;
    line-height: 1.5;
    color: var(--fab-text-muted);
  }
  .iterative-preview-controls {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
    min-width: 0;
  }
  .iterative-preview-no-actions {
    margin: 0;
    font-size: 11px;
    color: var(--fab-danger-text);
  }
  .iterative-preview-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    grid-auto-rows: 1fr;
    gap: var(--fab-space-2);
  }
  .iterative-preview-end-items {
    display: grid;
    gap: var(--fab-space-1);
  }
  .iterative-preview-produce,
  .iterative-preview-finish {
    margin: 0;
  }
  .iterative-preview-produce {
    font-size: 12px;
    font-weight: 600;
    color: var(--fab-text);
  }
  .iterative-preview-next {
    justify-self: start;
  }
</style>
