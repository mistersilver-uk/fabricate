<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Kicker, Button and ActionAdjustmentRowBody for the Action Adjustments that belong to one Status on the Sessions screen rather than offered as a vocabulary member -->
<!--
  The Action Adjustments of one Status, drawn in line inside its row: each one's full body in its
  own box, nameless and with a bin beside its Effect controls, then the dashed Add. An Action Adjustment belongs to a Status
  when one of its While rules says the Status is active; adding one here writes that rule, so the
  adjustment applies while this Status does. Edits apply as they are made, so there is no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `status` | `{ id, label }` | — | the owning Status |
  | `entries` | the Action Adjustments that belong to it | `[]` | drawn in library order |
  | `counters` / `actions` / `statuses` | `{ id, label }[]` | `[]` | what an adjustment may name |
  | `categories` | string[] | `[]` | the action categories "from" offers |
  | `circumstances` / `circumstancesOn` | `{ id, label }[]` / boolean | `null` / `false` | as `ActionAdjustmentRowBody` takes them |
  | `marksOf(id)` | function → `{ code, severity }[]` | `() => []` | one adjustment's readiness marks |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onAdd(statusId)` | async function → new id or falsy | — | adds one this Status owns, in one write |
  | `onUpdate(id, patch)` | function | no-op | writes an Action Adjustment |
  | `onDelete(id)` | async function → boolean | — | deletes an Action Adjustment |

  Invariants:
  - Every adjustment is open, so a faulted one is never hidden.
  - A new adjustment is written with the "Active status includes this status" rule in the one add,
    which the row neither shows nor offers, and its first control takes focus once in `entries`.
  - Deleting an adjustment asks nothing, because nothing else names it; focus returns to the Add.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../../components/Button.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import Well from '../../../../components/Well.svelte';
  import { interpolate } from '../../checks/checksCopy.js';

  import ActionAdjustmentRowBody from './ActionAdjustmentRowBody.svelte';

  let {
    status,
    entries = [],
    counters = [],
    actions = [],
    statuses = [],
    categories = [],
    circumstances = null,
    circumstancesOn = false,
    marksOf = () => [],
    text = (_key, fallback) => fallback,
    onAdd,
    onUpdate = () => {},
    onDelete,
  } = $props();

  let root = $state(null);
  let pendingId = $state('');

  $effect(() => {
    const id = pendingId;
    if (!id || !entries.some((entry) => entry.id === id)) return;
    let live = true;
    tick().then(() => {
      if (!live) return;
      pendingId = '';
      root
        ?.querySelector(`[data-iterative-adjustment="${id}"] [data-iterative-adjustment-op]`)
        ?.focus();
    });
    return () => {
      live = false;
    };
  });

  async function add() {
    const id = await onAdd(status.id);
    if (!id) return;
    pendingId = id;
  }

  async function remove(entry) {
    if (!(await onDelete(entry.id))) return;
    await tick();
    root?.querySelector('[data-iterative-add-adjustment-to]')?.focus();
  }
</script>

<div
  class="manager-iterative-status-adjustments"
  bind:this={root}
  data-iterative-status-adjustments={status.id}
>
  <Kicker>{text('FABRICATE.Admin.Manager.Iterative.Statuses.Adjustments', 'Adjustments')}</Kicker>
  {#if entries.length > 0}
    <p class="manager-iterative-status-adjustments-note" data-iterative-status-adjustments-note>
      {text(
        'FABRICATE.Admin.Manager.Iterative.Adjustments.OrderNote',
        'Increases and decreases apply before multipliers, whatever the order.'
      )}
    </p>
  {:else}
    <p class="manager-iterative-status-adjustments-empty" data-iterative-status-adjustments-empty>
      {text(
        'FABRICATE.Admin.Manager.Iterative.Statuses.AdjustmentsEmpty',
        'None yet. While this status is active, every cost and effect is exactly what its action says.'
      )}
    </p>
  {/if}
  {#each entries as entry, index (entry.id)}
    <Well
      class="manager-iterative-status-adjustment"
      role="group"
      aria-label={interpolate(
        text(
          'FABRICATE.Admin.Manager.Iterative.Statuses.AdjustmentGroup',
          '{status}, adjustment {n}'
        ),
        { status: status.label, n: index + 1 }
      )}
      data-iterative-adjustment={entry.id}
    >
      <ActionAdjustmentRowBody
        {entry}
        {counters}
        {actions}
        {statuses}
        {categories}
        {circumstances}
        {circumstancesOn}
        marks={marksOf(entry.id)}
        statusId={status.id}
        removeLabel={text(
          'FABRICATE.Admin.Manager.Iterative.Statuses.AdjustmentRemove',
          'Remove adjustment'
        )}
        onRemove={() => remove(entry)}
        {text}
        onUpdate={(patch) => onUpdate(entry.id, patch)}
      />
    </Well>
  {/each}
  <Button
    role="dashed"
    icon="fas fa-plus"
    data-iterative-add-adjustment-to={status.id}
    onclick={add}
  >
    {text('FABRICATE.Admin.Manager.Iterative.Adjustments.Add', 'Add adjustment')}
  </Button>
</div>

<style>
  .manager-iterative-status-adjustments {
    display: grid;
    gap: var(--fab-space-2);
    justify-items: start;
    min-width: 0;
  }

  .manager-iterative-status-adjustments > :global(*) {
    min-width: 0;
  }

  .manager-iterative-status-adjustments-note,
  .manager-iterative-status-adjustments-empty {
    margin: 0;
    color: var(--fab-text-subtle);
    font-size: 0.68rem;
    line-height: 1.45;
  }

  /* Each adjustment is a well across the status; `:global()` because `Well` writes it. */
  .manager-iterative-status-adjustments > :global(.manager-iterative-status-adjustment) {
    box-sizing: border-box;
    width: 100%;
  }
</style>
