<!-- Svelte 5 runes mode -->
<!--
  The Preview's step card: the step's title and status, its goal and what it would produce, Start
  on the ready face with its note or refusal, and the step's counters.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `model` | `iterativePreviewModel` output | required | The dry run as the step card reads it. |
  | `busy` | boolean | `false` | A press is pending, so Start is disabled. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Callbacks:
  - `onStart()` — runs the step start.

  Invariants:
  - The Actions kicker takes focus after a Start with no enabled card, so it is `tabindex="-1"`
    and declares `data-keyboard-focus`.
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

  let { model, busy = false, text, onStart = () => {} } = $props();

  const uid = $props.id();
  const noteId = `${uid}-start-note`;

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
</script>

<InspectorCard data-iterative-preview-step-card="">
  {#snippet title()}{model.title}{/snippet}
  {#snippet trailing()}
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
    {#if model.phase === 'ready'}
      <div class="iterative-preview-start">
        <Button
          role="primary"
          icon="fas fa-play"
          disabled={model.start.disabled || busy}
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
    {#if model.phase === 'running'}
      <Kicker as="span" tabindex="-1" data-keyboard-focus="true" data-iterative-preview-actions=""
        >{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Actions', 'Actions')}</Kicker
      >
    {/if}
  </div>
</InspectorCard>

<style>
  .iterative-preview-step {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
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
