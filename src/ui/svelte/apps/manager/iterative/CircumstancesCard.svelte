<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryListCard, StatusToggle, EmptyState, Notice, Select and ActionExpressionField for the Sessions screen's Circumstances card rather than offered as a vocabulary member -->
<!--
  The Circumstances card of the Sessions screen: the switch, the first session's circumstance, the
  circumstance roll, and the circumstances as an ordered, expandable list with the adder. Every
  control writes as it changes through its callbacks, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `block` | the circumstances block | `null` | the switch, the start, the roll and the list |
  | `library` | the iterative library | — | read for the circumstance readiness marks |
  | `counters` | the library's Counters | `[]` | what the roll and a bonus may read |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onEnable(on)` | function | no-op | turns circumstances on or off |
  | `onUpdateBlock(patch)` | function | no-op | writes `startId` or `roll` |
  | `onAdd()` | async function → new id or falsy | — | the add |
  | `onUpdate(id, patch)` | function | no-op | writes a circumstance |
  | `onReorder(from, to)` | function | no-op | moves a circumstance |
  | `onDelete(entry)` | async function → boolean | — | confirms, then deletes a circumstance |
  | `Twister` | a Mersenne Twister class | Foundry's | the generator a sampled roll's odds draw from |

  Invariants:
  - The switch writes at once; turning it on with none seeds Normal and Good.
  - A block kept as authored is read only: a blocking Notice stands in for every control.
  - A delete confirms with where the circumstance is named, is announced and focused by
    `LibraryListCard`, as Statuses does; an added row opens and its name takes focus.
  - The first row with a blocking fault stands open on arrival, until the GM opens or closes a row.
-->
<script>
  import EmptyState from '../../../components/EmptyState.svelte';
  import Notice from '../../../components/Notice.svelte';
  import Select from '../../../components/Select.svelte';
  import StatusToggle from '../../../components/StatusToggle.svelte';
  import { CIRCUMSTANCE_READINESS_MESSAGES } from '../../../../../systems/iterative/circumstanceReadiness.js';

  import ActionExpressionField from './ActionExpressionField.svelte';
  import CircumstanceRowBody from './CircumstanceRowBody.svelte';
  import CircumstanceRowLine from './CircumstanceRowLine.svelte';
  import { createOddsReader, rangeOddsText, rollReadingText } from './circumstanceOdds.js';
  import {
    ROLL_CODES,
    START_CODES,
    blockFaults,
    circumstanceBlock,
    circumstanceFaults,
    firstFaultedId,
    openCircumstanceId,
    rangeFaulted,
    rowFaults,
    startOptions,
  } from './circumstancesCardModel.js';
  import FaultLine from './FaultLine.svelte';
  import { iterativeIssueSentence } from './iterativeFaultCopy.js';
  import IterativeWord from './IterativeWord.svelte';
  import LibraryListCard from './LibraryListCard.svelte';
  import { interpolate } from '../checks/checksCopy.js';

  let {
    block = null,
    library = null,
    counters = [],
    text = (_key, fallback) => fallback,
    Twister = undefined,
    onEnable = () => {},
    onUpdateBlock = () => {},
    onAdd,
    onUpdate = () => {},
    onReorder = () => {},
    onDelete,
  } = $props();

  const readOdds = $derived(createOddsReader(Twister));
  const INVALID = 'iterativeCircumstancesInvalid';
  const EMPTY = 'iterativeCircumstancesEmpty';

  // `null` until the GM opens or closes a row, so a faulted row stands open only on arrival.
  let expandedId = $state(null);

  const shape = $derived(circumstanceBlock(block));
  const kept = $derived(shape.kept);
  const on = $derived(shape.on);
  const list = $derived(shape.list);
  const faults = $derived(circumstanceFaults(library));
  const faultsIdOf = (id) => `iterative-circumstance-faults-${id}`;
  const rangeFaultId = (id) => (rangeFaulted(faults, id) ? faultsIdOf(id) : '');
  const openId = $derived(openCircumstanceId(expandedId, list, firstFaultedId(list, faults)));
  const nameOf = (entry) => entry.label || entry.id;
  const mainOdds = $derived(on ? readOdds(block.roll) : null);
  const followOdds = (roll, range) => rangeOddsText(readOdds(roll ?? ''), range, text);
  const sentence = (fault) => iterativeIssueSentence(fault, text) || undefined;
  const emptySentence = () =>
    text(
      'FABRICATE.Admin.Manager.Iterative.Circumstances.EmptyList',
      'No circumstances yet. Add at least one, or turn circumstances off.'
    );
  const START_OPTIONS = $derived(startOptions(list));
</script>

{#snippet trailing()}
  {#if !kept}
    <StatusToggle
      semantics="switch"
      {on}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Circumstances.Title', 'Circumstances')}
      data-iterative-circumstances-switch
      onclick={() => onEnable(!on)}
    />
  {/if}
{/snippet}
{#snippet note()}{text(
    'FABRICATE.Admin.Manager.Iterative.Circumstances.Note',
    'Each session has a circumstance that players see before choosing an action.'
  )}{/snippet}
{#snippet standIn()}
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
  {:else}
    <EmptyState
      inline
      hint={text(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.Off',
        'Circumstances are off, so every session plays the same way. Turn them on to roll a circumstance before each session.'
      )}
      data-iterative-circumstances-off
    />
  {/if}
{/snippet}
{#snippet before()}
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
          onChange={(startId) => onUpdateBlock({ startId })}
        />
        <FaultLine faults={blockFaults(faults, START_CODES)} {sentence} {text} />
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
        {counters}
        faults={blockFaults(faults, ROLL_CODES)}
        reading={(roll) => rollReadingText(roll, text)}
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.Roll',
          'Circumstance roll'
        )}
        {text}
        onChange={(roll) => onUpdateBlock({ roll })}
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
{/snippet}
{#snippet after()}
  <p class="manager-iterative-circumstances-explainer">
    {text(
      'FABRICATE.Admin.Manager.Iterative.Circumstances.Explainer',
      'After each session, the roll picks the next circumstance by its range. Leave both ends blank for one that only follows another. The check bonus applies to checks made during it.'
    )}
  </p>
{/snippet}
{#snippet row(entry)}
  <CircumstanceRowLine
    circumstance={entry}
    {list}
    odds={rangeOddsText(mainOdds, entry.range, text)}
    rangeFaultId={rangeFaultId(entry.id)}
    {text}
    onUpdate={(patch) => onUpdate(entry.id, patch)}
  />
{/snippet}
{#snippet body(entry)}
  <CircumstanceRowBody
    circumstance={entry}
    {list}
    {counters}
    odds={followOdds}
    faults={rowFaults(faults, entry.id)}
    faultsId={faultsIdOf(entry.id)}
    {sentence}
    {text}
    onUpdate={(patch) => onUpdate(entry.id, patch)}
  />
{/snippet}

<LibraryListCard
  title={text('FABRICATE.Admin.Manager.Iterative.Circumstances.Title', 'Circumstances')}
  {note}
  {trailing}
  hooks={{
    list: 'data-iterative-circumstance-list',
    row: 'data-iterative-circumstance-row',
    remove: 'data-iterative-circumstance-delete',
    adder: 'data-iterative-add-circumstance',
    status: 'data-iterative-circumstances-status',
    name: 'data-iterative-circumstance-name',
  }}
  items={list}
  itemLabel={nameOf}
  numbered
  expandable
  reorderable
  expandedId={openId}
  onToggle={(id) => (expandedId = id)}
  standIn={kept || !on ? standIn : undefined}
  {before}
  {after}
  {row}
  {body}
  adderLabel={text('FABRICATE.Admin.Manager.Iterative.Circumstances.Add', 'Add circumstance')}
  {onAdd}
  {onReorder}
  onRemove={onDelete}
  deletedText={(name) =>
    interpolate(
      text('FABRICATE.Admin.Manager.Iterative.Circumstances.Deleted', '{name} deleted.'),
      { name }
    )}
  data-iterative-circumstances=""
  data-enabled={on || undefined}
/>

<style>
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
