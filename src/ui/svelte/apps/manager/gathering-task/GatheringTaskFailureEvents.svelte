<!--
  A d100 task's events on failure: one `SortableList` row per tie, unordered, each naming one of
  the system's events, whether a failed attempt always brings it or shifts its chance, and that
  signed shift, read under the system's Modifier mode. One tie per event, so a row offers only the
  events no other row names, and the footer adds a tie on the first untied event, or says why it
  cannot. A system whose failures only events cause reads no tie (`readable` false): the card says
  so and offers only the removal of ties it holds.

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
  import { FAILURE_TIES_TARGET, failureEventTarget } from './gatheringFailureReadiness.js';
  import { addTie, patchTie, removeTie, shiftText, tieOptions } from './gatheringFailureTab.js';

  let {
    text,
    ties = [],
    events = [],
    modifierMode = 'additive',
    // Whether a failure the system can cause reads ties at all: a rule or a trigger failure does.
    readable = true,
    // Opens Gathering › Events, where a system with no events gets its first.
    onOpenEvents = null,
    onChange = () => {},
  } = $props();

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
  const uid = $props.id();
  const addReasonId = `${uid}-add-reason`;

  const eventOf = (tie) => events.find((event) => event?.id === tie.eventId) ?? null;
  const nameOf = (tie) =>
    eventOf(tie)?.name ||
    text('FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.UnknownEvent', 'Missing event');
  const named = (key, fallback, tie) => text(key, fallback).replace('{name}', () => nameOf(tie));
  const canAdd = $derived(tieOptions(events, ties).length > 0);
  // Why Add event is off: the system has no event, or every event is already tied.
  const addReason = $derived.by(() => {
    if (canAdd) return '';
    if (!events.some((event) => event?.id)) {
      return text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.NoEvents',
        'This system has no events yet.'
      );
    }
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.AllTied',
      'Every event in this system is tied to failing this task.'
    );
  });
  const noEvents = $derived(!canAdd && !events.some((event) => event?.id));
  const valueText = (value) => shiftText(text, value, modifierMode);
  const hint = $derived(
    [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Hint',
        'A failure can make an event certain, or shift its chance, for this task only, where the environment offers the event.'
      ),
      text(...(MODE_SENTENCES[modifierMode] ?? MODE_SENTENCES.additive)),
      ties.length === 0
        ? text(
            'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Empty',
            'No event is tied to failing this task. Events still roll on their own chance.'
          )
        : '',
    ]
      .filter(Boolean)
      .join(' ')
  );
  const modeOptions = $derived([
    {
      value: 'forced',
      label: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Forced',
        'Always happens'
      ),
    },
    {
      value: 'chance',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Chance', 'Chance'),
    },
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
  const unreadHint = $derived(
    text(
      'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Unread',
      'A failure caused by an event does not change other events, so events on failure need a failure rule or a failing trigger.'
    )
  );
</script>

{#snippet line(tie)}
  {@const event = eventOf(tie)}
  <div class="manager-gathering-failure-event">
    <span class="manager-gathering-failure-event-mark" aria-hidden="true">
      {#if event?.img}<img src={event.img} alt="" />{:else}<i class="fas fa-masks-theater"></i>{/if}
    </span>
    <span class="manager-gathering-failure-event-select">
      <Select
        size="inline"
        fill
        value={tie.eventId}
        options={tieOptions(events, ties, tie.eventId).map((option) => ({
          value: option.id,
          label: option.name || option.id,
        }))}
        placeholder={nameOf(tie)}
        ariaLabel={named(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.EventFor',
          'Event for {name}',
          tie
        )}
        triggerProps={{ 'data-gathering-failure-event-select': tie.id }}
        validationTarget={failureEventTarget(tie.id)}
        onChange={(eventId) => patch(tie, { eventId })}
      />
    </span>
    <SegmentedControl
      density="inline"
      options={modeOptions}
      value={tie.mode}
      ariaLabel={named(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Mode',
        'How a failure brings {name}',
        tie
      )}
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
          numberLabel={named(
            'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.ChanceNumber',
            'Chance shift for {name}',
            tie
          )}
          rangeLabel={named(
            'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.ChanceRange',
            'Chance shift for {name}',
            tie
          )}
          {valueText}
          resolveColor={chanceColor}
          numberInputProps={{ 'data-gathering-failure-event-value': tie.id }}
          onChange={(value) => patch(tie, { value })}
        />
      </span>
    {:else}
      <span class="manager-gathering-failure-event-forced" data-gathering-failure-event-forced
        >{text(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.ForcedNote',
          'Fires on every failure of this task.'
        )}</span
      >
    {/if}
  </div>
{/snippet}

{#snippet adder()}
  <li class="manager-gathering-failure-event-adder">
    <Button
      role="dashed"
      fullWidth
      disabled={!canAdd}
      aria-describedby={addReason ? addReasonId : undefined}
      data-gathering-add-failure-event=""
      onclick={add}
    >
      <i class="fas fa-plus" aria-hidden="true"></i>
      <span>{text('FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Add', 'Add event')}</span
      >
    </Button>
    {#if addReason}
      <p class="manager-gathering-failure-event-reason" data-gathering-failure-add-reason>
        <span id={addReasonId}>{addReason}</span>
        {#if noEvents && onOpenEvents}
          <Button role="ghost" data-gathering-failure-open-events="" onclick={() => onOpenEvents()}>
            <span
              >{text(
                'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.OpenEvents',
                'Open Events'
              )}</span
            >
            <i class="fas fa-arrow-right" aria-hidden="true"></i>
          </Button>
        {/if}
      </p>
    {/if}
  </li>
{/snippet}

<GatheringTaskCard
  class="manager-task-failure-events-card"
  title={text('FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Title', 'Events on failure')}
  hint={readable ? hint : unreadHint}
  data-gathering-task-failure-events={readable ? '' : 'unread'}
>
  {#if readable}
    <div class="manager-gathering-failure-events" bind:this={root}>
      <SortableList
        items={ties}
        itemLabel={nameOf}
        reorderable={false}
        removable
        removeIcon="fas fa-trash"
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.Title',
          'Events on failure'
        )}
        rowData={(tie) => ({ [ROW_HOOK]: tie.id })}
        onRemove={remove}
        row={line}
        footer={adder}
      />
    </div>
  {:else if ties.length > 0}
    <div>
      <Button
        role="danger"
        data-gathering-failure-remove-unread=""
        data-validation-target={FAILURE_TIES_TARGET}
        onclick={() => onChange([])}
      >
        <i class="fas fa-trash" aria-hidden="true"></i>
        <span
          >{text(
            'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents.RemoveUnread',
            'Remove events on failure'
          )}</span
        >
      </Button>
    </div>
  {/if}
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

  /* The event's art in the 28px mark a component row leads with. */
  .manager-gathering-failure-event-mark {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    overflow: hidden;
    border: 1px solid var(--fab-border);
    border-radius: 7px;
    color: var(--fab-text-muted);
    background: var(--fab-overlay-dark-18);
  }

  .manager-gathering-failure-event-mark img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .manager-gathering-failure-event-select {
    flex: 0 1 14rem;
    min-width: 10rem;
  }

  /* The forced note and Add event's reason read at the card note's size, as quiet as it. */
  .manager-gathering-failure-event-forced,
  .manager-gathering-failure-event-reason {
    color: var(--fab-text-muted);
    font-size: 11px;
    line-height: 1.5;
  }

  .manager-gathering-failure-event-forced {
    flex: 1 1 200px;
    min-width: 0;
  }

  .manager-gathering-failure-event-reason {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    margin: var(--fab-space-2) 0 0;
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
