<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard, StatusToggle, EmptyState, Select, ActionExpressionField, SortableList and Button for the Sessions screen's Circumstances card rather than offered as a vocabulary member -->
<!--
  The Circumstances card of the Sessions screen: the switch, the first session's circumstance, the
  circumstance roll, and the circumstances as an ordered, expandable list with the adder. Every
  control writes as it changes through the route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `route` | the `iterativeRouteModel` instance | — | the block, the library and the writes |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `Twister` | a Mersenne Twister class | Foundry's | the generator a sampled roll's odds draw from |

  Invariants:
  - The switch writes at once; turning it on with none seeds Normal and Good.
  - A block kept as authored is read only: a blocking Notice stands in for every control.
  - A delete confirms with where the circumstance is named, is announced through the card's own
    live region, and hands focus on as Statuses does; an added row's name takes focus.
  - The first row with a blocking fault stands open on arrival, until the GM opens or closes a row.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Notice from '../../../components/Notice.svelte';
  import Select from '../../../components/Select.svelte';
  import SortableList from '../../../components/SortableList.svelte';
  import StatusToggle from '../../../components/StatusToggle.svelte';
  import {
    CIRCUMSTANCE_READINESS_MESSAGES,
    CIRCUMSTANCE_WARNING_CODES,
    circumstanceLibraryRows,
  } from '../../../../../systems/iterative/circumstanceReadiness.js';
  import { circumstancesFault } from '../../../../../systems/normalize/iterativeCircumstances.js';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';

  import ActionExpressionField from './ActionExpressionField.svelte';
  import CircumstanceRowBody from './CircumstanceRowBody.svelte';
  import CircumstanceRowLine from './CircumstanceRowLine.svelte';
  import { createOddsReader, rangeOddsText, rollReadingText } from './circumstanceOdds.js';
  import FaultLine from './FaultLine.svelte';
  import { iterativeIssueSentence } from './iterativeIssueCopy.js';
  import IterativeWord from './IterativeWord.svelte';
  import { focusAfterLibraryDelete, focusRowName } from './libraryRowFocus.js';
  import { interpolate } from '../checks/checksCopy.js';

  let { route, text = (_key, fallback) => fallback, Twister = undefined } = $props();

  const readOdds = $derived(createOddsReader(Twister));
  const INVALID = 'iterativeCircumstancesInvalid';
  const EMPTY = 'iterativeCircumstancesEmpty';
  // Block-level rows drawn under the start, the roll or the list; every other one is a row's.
  const START_CODES = new Set(['iterativeCircumstanceStartMissing']);
  const ROLL_CODES = new Set([
    'iterativeCircumstanceRollInvalid',
    'iterativeCircumstanceRollGaps',
    'iterativeCircumstanceNeverChanges',
  ]);
  // A row's range faults, which mark its range ends and lead its fault lines.
  const RANGE_CODES = new Set([
    'iterativeCircumstanceRangesOverlap',
    'iterativeCircumstanceRangeInverted',
  ]);

  let card = $state(null);
  // `null` until the GM opens or closes a row, so a faulted row stands open only on arrival.
  let expandedId = $state(null);
  let announcement = $state('');

  const block = $derived(route.circumstances);
  const kept = $derived(block != null && circumstancesFault(block) !== null);
  const on = $derived(!kept && block?.enabled === true);
  const list = $derived(on ? arrayOrEmpty(block.list) : []);
  const faults = $derived(
    circumstanceLibraryRows(route.library).map((row) => ({
      code: row.code,
      recordId: row.record?.id ?? null,
      message: CIRCUMSTANCE_READINESS_MESSAGES[row.code],
      severity:
        row.severity ?? (CIRCUMSTANCE_WARNING_CODES.includes(row.code) ? 'warning' : 'critical'),
    }))
  );
  const blockFaults = (codes) => faults.filter((f) => f.recordId === null && codes.has(f.code));
  const rowFaults = (id) => {
    const own = faults.filter((fault) => fault.recordId === id);
    return [
      ...own.filter((f) => RANGE_CODES.has(f.code)),
      ...own.filter((f) => !RANGE_CODES.has(f.code)),
    ];
  };
  const faultsIdOf = (id) => `iterative-circumstance-faults-${id}`;
  const rangeFaultId = (id) =>
    faults.some((f) => f.recordId === id && RANGE_CODES.has(f.code)) ? faultsIdOf(id) : '';
  const firstFaulted = $derived(
    list.find((entry) => faults.some((f) => f.recordId === entry.id && f.severity === 'critical'))
      ?.id ?? ''
  );
  const openId = $derived.by(() => {
    if (expandedId === null) return firstFaulted;
    return list.some((entry) => entry.id === expandedId) ? expandedId : '';
  });
  const nameOf = (entry) => entry.label || entry.id;
  const mainOdds = $derived(on ? readOdds(block.roll) : null);
  const followOdds = (roll, range) => rangeOddsText(readOdds(roll ?? ''), range, text);
  const sentence = (fault) => iterativeIssueSentence(fault, text) || undefined;
  const emptySentence = () =>
    text(
      'FABRICATE.Admin.Manager.Iterative.Circumstances.EmptyList',
      'No circumstances yet. Add at least one, or turn circumstances off.'
    );
  const START_OPTIONS = $derived(list.map((entry) => ({ value: entry.id, label: nameOf(entry) })));

  async function add() {
    const id = await route.addCircumstance();
    if (!id) return;
    expandedId = id;
    await tick();
    focusRowName(card, `[data-iterative-circumstance-name="${id}"]`);
  }

  async function remove(entry) {
    const index = list.indexOf(entry);
    if (!(await route.deleteCircumstance(entry))) return;
    announcement = '';
    await tick();
    announcement = interpolate(
      text('FABRICATE.Admin.Manager.Iterative.Circumstances.Deleted', '{name} deleted.'),
      { name: nameOf(entry) }
    );
    focusAfterLibraryDelete(
      card,
      {
        rowSelector: '[data-iterative-circumstance-row]',
        adderSelector: '[data-iterative-add-circumstance]',
      },
      index
    );
  }
</script>

{#snippet toggle()}
  {#if !kept}
    <StatusToggle
      semantics="switch"
      {on}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Circumstances.Title', 'Circumstances')}
      data-iterative-circumstances-switch
      onclick={() => route.setCircumstancesEnabled(!on)}
    />
  {/if}
{/snippet}

<InspectorCard
  class="manager-iterative-sessions-card"
  data-iterative-circumstances=""
  data-enabled={on || undefined}
>
  {#snippet title()}{text(
      'FABRICATE.Admin.Manager.Iterative.Circumstances.Title',
      'Circumstances'
    )}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Iterative.Circumstances.Note',
      'Each session has a circumstance that players see before choosing an action.'
    )}{/snippet}
  {#snippet trailing()}{@render toggle()}{/snippet}
  <div class="manager-iterative-circumstances" bind:this={card}>
    {#if kept}
      <Notice
        blocking
        tone="danger"
        icon="fas fa-circle-xmark"
        title={iterativeIssueSentence(
          { code: INVALID, message: CIRCUMSTANCE_READINESS_MESSAGES[INVALID] },
          text
        )}
        detail={text(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.InvalidDetail',
          'They are kept as they were saved, so they can’t be changed here.'
        )}
        data-iterative-blocking-notice
        data-issue-code={INVALID}
      />
    {:else if !on}
      <EmptyState
        inline
        hint={text(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.Off',
          'Circumstances are off, so every session plays the same way. Turn them on to roll a circumstance before each session.'
        )}
        data-iterative-circumstances-off
      />
    {:else}
      <div class="manager-iterative-circumstances-head">
        <div class="manager-iterative-circumstances-field">
          <IterativeWord
            >{text(
              'FABRICATE.Admin.Manager.Iterative.Circumstances.Start',
              'The first session is'
            )}</IterativeWord
          >
          <div class="manager-iterative-circumstances-stack">
            <Select
              size="inline"
              options={START_OPTIONS}
              value={START_OPTIONS.some((option) => option.value === block.startId)
                ? block.startId
                : null}
              ariaLabel={text(
                'FABRICATE.Admin.Manager.Iterative.Circumstances.Start',
                'The first session is'
              )}
              triggerProps={{ 'data-iterative-circumstance-start': '' }}
              onChange={(startId) => route.updateCircumstances({ startId })}
            />
            <FaultLine faults={blockFaults(START_CODES)} {sentence} {text} />
          </div>
        </div>
        <div class="manager-iterative-circumstances-field">
          <IterativeWord
            >{text(
              'FABRICATE.Admin.Manager.Iterative.Circumstances.Roll',
              'Circumstance roll'
            )}</IterativeWord
          >
          <ActionExpressionField
            value={block.roll ?? ''}
            profile="circumstanceRoll"
            kind="circumstanceRoll"
            counters={route.counters}
            faults={blockFaults(ROLL_CODES)}
            reading={(roll) => rollReadingText(roll, text)}
            ariaLabel={text(
              'FABRICATE.Admin.Manager.Iterative.Circumstances.Roll',
              'Circumstance roll'
            )}
            {text}
            onChange={(roll) => route.updateCircumstances({ roll })}
          />
        </div>
      </div>
      {#if list.length === 0}
        <FaultLine
          faults={faults.filter((fault) => fault.code === EMPTY)}
          sentence={emptySentence}
          {text}
        />
      {/if}
      <SortableList
        items={list}
        itemLabel={nameOf}
        ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Circumstances.Title', 'Circumstances')}
        numbered
        removable
        expandable
        expandedId={openId}
        onToggle={(id) => (expandedId = id)}
        onReorder={route.reorderCircumstances}
        onRemove={remove}
        data-iterative-circumstance-list
        rowData={(entry) => ({ 'data-iterative-circumstance-row': entry.id })}
        removeData={(entry) => ({ 'data-iterative-circumstance-delete': entry.id })}
      >
        {#snippet row(entry)}
          <CircumstanceRowLine
            circumstance={entry}
            {list}
            odds={rangeOddsText(mainOdds, entry.range, text)}
            rangeFaultId={rangeFaultId(entry.id)}
            {text}
            onUpdate={(patch) => route.updateCircumstance(entry.id, patch)}
          />
        {/snippet}
        {#snippet body(entry)}
          <CircumstanceRowBody
            circumstance={entry}
            {list}
            counters={route.counters}
            odds={followOdds}
            faults={rowFaults(entry.id)}
            faultsId={faultsIdOf(entry.id)}
            {sentence}
            {text}
            onUpdate={(patch) => route.updateCircumstance(entry.id, patch)}
          />
        {/snippet}
        {#snippet footer()}
          <li class="manager-iterative-circumstance-add">
            <Button
              role="dashed"
              fullWidth
              icon="fas fa-plus"
              data-iterative-add-circumstance
              onclick={add}
            >
              {text('FABRICATE.Admin.Manager.Iterative.Circumstances.Add', 'Add circumstance')}
            </Button>
          </li>
        {/snippet}
      </SortableList>
      <p class="manager-iterative-circumstances-explainer">
        {text(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.Explainer',
          'After each session, the roll picks the next circumstance by its range. Leave both ends blank for one that only follows another. The check bonus applies to checks made during it.'
        )}
      </p>
    {/if}
    <p class="visually-hidden" aria-live="polite" data-iterative-circumstances-status>
      {announcement}
    </p>
  </div>
</InspectorCard>

<style>
  .manager-iterative-circumstances {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .manager-iterative-circumstances-head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-3) var(--fab-space-5);
    min-width: 0;
  }

  .manager-iterative-circumstances-field {
    display: flex;
    flex: 1 1 16rem;
    align-items: flex-start;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .manager-iterative-circumstances-stack {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  .manager-iterative-circumstances-explainer {
    margin: 0;
    color: var(--fab-text-subtle);
    font-size: 0.68rem;
    line-height: 1.45;
  }
</style>
