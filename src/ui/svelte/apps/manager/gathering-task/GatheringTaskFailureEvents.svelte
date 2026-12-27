<!--
  A d100 task's events on failure: one `SortableList` row per tie, unordered, each naming one of
  the system's events, whether a failed attempt always brings it or shifts its chance, and that
  signed shift, read under the system's Modifier mode. One tie per event, so a row offers only the
  events no other row names, and the footer adds a tie on the first untied event.

  Focus: Add event moves to the new row's event select; a removed row hands focus to the next
  row's remove, or to Add event when it was the last.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import ChanceSlider from '../../../components/ChanceSlider.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Select from '../../../components/Select.svelte';
  import SortableList from '../../../components/SortableList.svelte';
  import { createPendingFocus } from '../../../util/pendingFocus.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import { addTie, patchTie, removeTie, tieOptions } from './gatheringFailureTab.js';

  let { text, ties = [], events = [], modifierMode = 'additive', onChange = () => {} } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents';
  const ROW_HOOK = 'data-gathering-failure-event';
  const MODE_SENTENCES = {
    additive: [
      'FABRICATE.Admin.Manager.Environment.Rules.Effective.ModifierAdditive',
      'A +10 modifier lifts a 40% chance to 50%.',
    ],
    multiplicative: [
      'FABRICATE.Admin.Manager.Environment.Rules.Effective.ModifierMultiplicative',
      'A +10 modifier lifts a 40% chance to 44%.',
    ],
  };

  let root = $state(null);
  const pending = createPendingFocus();

  const nameOf = (tie) =>
    events.find((event) => event?.id === tie.eventId)?.name ||
    text(`${KEY}.UnknownEvent`, 'Missing event');
  const canAdd = $derived(tieOptions(events, ties).length > 0);
  const hint = $derived(
    [
      text(
        `${KEY}.Hint`,
        'A failure can make an event certain, or shift its chance, for this task only.'
      ),
      text(...(MODE_SENTENCES[modifierMode] ?? MODE_SENTENCES.additive)),
      ties.length === 0
        ? text(
            `${KEY}.Empty`,
            'No event is tied to failing this task. Events still roll on their own chance.'
          )
        : '',
    ]
      .filter(Boolean)
      .join(' ')
  );
  const modeOptions = $derived([
    { value: 'forced', label: text(`${KEY}.Forced`, 'Always happens') },
    { value: 'chance', label: text(`${KEY}.Chance`, 'Chance') },
  ]);

  function add() {
    const next = addTie(ties, events);
    if (next === ties) return;
    pending.arm({ added: next.at(-1).id });
    onChange(next);
  }

  function remove(tie) {
    const index = ties.findIndex((entry) => entry.id === tie.id);
    pending.arm({ removed: tie.id, next: ties[index + 1]?.id ?? '' });
    onChange(removeTie(ties, tie.id));
  }

  // The new row's event select; after a removal the next row's remove, else Add event.
  function focusTarget(request) {
    const row = (id) => `[${ROW_HOOK}="${id}"]`;
    if (request.added)
      return root?.querySelector(`[data-gathering-failure-event-select="${request.added}"]`);
    if (request.next) return root?.querySelector(`${row(request.next)} [data-sortable-remove]`);
    return root?.querySelector('[data-gathering-add-failure-event]');
  }

  $effect(() => {
    const ids = ties.map((tie) => tie.id);
    pending.settle(
      (request) => (request.added ? ids.includes(request.added) : !ids.includes(request.removed)),
      (request) => focusTarget(request)?.focus()
    );
  });
  const patch = (tie, change) => onChange(patchTie(ties, tie.id, change));
  const chanceColor = (value) => (value < 0 ? 'var(--fab-danger)' : 'var(--fab-success)');
</script>

{#snippet line(tie)}
  <div class="manager-gathering-failure-event">
    <span class="manager-gathering-failure-event-select">
      <Select
        size="inline"
        fill
        value={tie.eventId}
        options={tieOptions(events, ties, tie.eventId).map((event) => ({
          value: event.id,
          label: event.name || event.id,
        }))}
        placeholder={nameOf(tie)}
        ariaLabel={text(`${KEY}.Event`, 'Event')}
        triggerProps={{ 'data-gathering-failure-event-select': tie.id }}
        onChange={(eventId) => patch(tie, { eventId })}
      />
    </span>
    <SegmentedControl
      density="inline"
      options={modeOptions}
      value={tie.mode}
      ariaLabel={text(`${KEY}.Mode`, 'How a failure brings {name}').replace('{name}', nameOf(tie))}
      optionDataAttr="data-gathering-failure-event-mode"
      onChange={(mode) => patch(tie, { mode })}
    />
    {#if tie.mode === 'chance'}
      <span class="manager-gathering-failure-event-chance">
        <ChanceSlider
          signed
          min={-100}
          max={100}
          value={tie.value ?? 0}
          numberLabel={text(`${KEY}.ChanceNumber`, 'Chance shift for {name}').replace(
            '{name}',
            nameOf(tie)
          )}
          rangeLabel={text(`${KEY}.ChanceRange`, 'Chance shift for {name}').replace(
            '{name}',
            nameOf(tie)
          )}
          resolveColor={chanceColor}
          numberInputProps={{ 'data-gathering-failure-event-value': tie.id }}
          onChange={(value) => patch(tie, { value })}
        />
      </span>
    {/if}
  </div>
{/snippet}

{#snippet adder()}
  <li class="manager-gathering-failure-event-adder">
    <Button
      role="dashed"
      fullWidth
      disabled={!canAdd}
      data-gathering-add-failure-event=""
      onclick={add}
    >
      <i class="fas fa-plus" aria-hidden="true"></i>
      <span>{text(`${KEY}.Add`, 'Add event')}</span>
    </Button>
  </li>
{/snippet}

<GatheringTaskCard
  class="manager-task-failure-events-card"
  title={text(`${KEY}.Title`, 'Events on failure')}
  {hint}
  data-gathering-task-failure-events=""
>
  <div class="manager-gathering-failure-events" bind:this={root}>
    <SortableList
      items={ties}
      itemLabel={nameOf}
      reorderable={false}
      removable
      removeIcon="fas fa-trash"
      ariaLabel={text(`${KEY}.Title`, 'Events on failure')}
      rowData={(tie) => ({ [ROW_HOOK]: tie.id })}
      onRemove={remove}
      row={line}
      footer={adder}
    />
  </div>
</GatheringTaskCard>

<style>
  .manager-gathering-failure-events {
    min-width: 0;
  }

  /* One line where it fits: the event, how it comes, then the shift taking what is left. */
  .manager-gathering-failure-event {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
  }

  .manager-gathering-failure-event-select {
    flex: 0 1 14rem;
    min-width: 10rem;
  }

  .manager-gathering-failure-event-chance {
    display: flex;
    flex: 1 1 200px;
    min-width: 0;
  }

  .manager-gathering-failure-event-chance > :global(*) {
    flex: 1 1 auto;
  }

  /* Room for a signed three-digit shift beside its unit, as a drop rule's chance has. */
  .manager-gathering-failure-event-chance :global(.manager-drop-rate-value) {
    grid-template-columns: 72px minmax(0, 1fr);
  }

  .manager-gathering-failure-event-adder {
    list-style: none;
  }
</style>
