<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard, SortableList, Chip, EmptyState and Button for the Sessions screen's Statuses card rather than offered as a vocabulary member -->
<!--
  The Statuses card of the Sessions screen: the system's Workpiece Statuses as an ordered,
  expandable list with the adder and the empty state. Edits apply as they are made through the
  route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `route` | the `iterativeRouteModel` instance | — | the statuses, the library and recipes they are used in, and the writes |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Library order is the order the player's chips, the Preview row and the effect target list use.
  - A persisted duplicate name opens its row, and the row cannot be collapsed while it holds.
  - A delete confirms with where the status is used, is announced through the card's own live
    region, which outlives the list when the last row goes, and hands focus to the next row, the
    previous one, or the adder.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import SortableList from '../../../components/SortableList.svelte';
  import { interpolate } from '../checks/checksCopy.js';

  import WorkpieceStatusRowBody from './WorkpieceStatusRowBody.svelte';
  import { duplicateLibraryIds } from './iterativeLibraryModel.js';
  import { statusAppliedCount, statusUses } from './workpieceStatusModel.js';

  let { route, text = (_key, fallback) => fallback } = $props();

  let card = $state(null);
  let announcement = $state('');
  let expandedId = $state('');
  let focusNameId = $state('');

  const statuses = $derived(route.statuses);
  const duplicates = $derived(duplicateLibraryIds(statuses));
  const openId = $derived(
    statuses.some((status) => status.id === expandedId)
      ? expandedId
      : (statuses.find((status) => duplicates.has(status.id))?.id ?? '')
  );
  const nameOf = (status) => status.label || status.id;

  function usageText(status) {
    const count = statusAppliedCount(route.library, status.id);
    if (count === 0) {
      return text(
        'FABRICATE.Admin.Manager.Iterative.StatusUsageNone',
        'Not applied by any action yet'
      );
    }
    return count === 1
      ? text('FABRICATE.Admin.Manager.Iterative.StatusUsageOne', 'Applied by 1 action')
      : interpolate(
          text('FABRICATE.Admin.Manager.Iterative.StatusUsage', 'Applied by {count} actions'),
          { count }
        );
  }

  async function add() {
    const id = await route.addStatus();
    if (!id) return;
    expandedId = id;
    focusNameId = id;
  }

  $effect(() => {
    const id = focusNameId;
    if (!id || !statuses.some((status) => status.id === id)) return;
    tick().then(() => {
      const input = card?.querySelector(`[data-iterative-status-name="${id}"]`);
      input?.focus();
      input?.select();
      focusNameId = '';
    });
  });

  /** Focuses the row now at `index`, else the one before it, else the adder. */
  function focusAfterDelete(index) {
    const rows = [...(card?.querySelectorAll('[data-iterative-status]') ?? [])];
    const next = (rows[index] ?? rows[index - 1])?.querySelector('[data-sortable-disclosure]');
    (next ?? card?.querySelector('[data-iterative-add-status]'))?.focus();
  }

  async function remove(status) {
    const index = statuses.indexOf(status);
    const uses = statusUses(route.library, route.recipes, status.id);
    if (!(await route.deleteStatus(status, uses))) return;
    announcement = '';
    await tick();
    announcement = interpolate(
      text('FABRICATE.Admin.Manager.Iterative.StatusDeleted', '{name} deleted.'),
      { name: nameOf(status) }
    );
    focusAfterDelete(index);
  }
</script>

<InspectorCard class="manager-iterative-sessions-card" data-iterative-statuses-card="">
  {#snippet title()}{text('FABRICATE.Admin.Manager.Iterative.Statuses.Title', 'Statuses')}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Iterative.Statuses.Lede',
      'A status lasts a number of sessions. Actions apply or remove it.'
    )}{/snippet}
  <div class="manager-iterative-statuses" bind:this={card}>
    {#if statuses.length === 0}
      <EmptyState
        inline
        hint={text(
          'FABRICATE.Admin.Manager.Iterative.Statuses.Empty',
          'No statuses yet. Add one for anything that should last a few sessions, such as a buff.'
        )}
        data-iterative-status-list-empty
      />
    {/if}
    <SortableList
      items={statuses}
      itemLabel={nameOf}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Statuses.Title', 'Statuses')}
      numbered
      removable
      expandable
      expandedId={openId}
      onToggle={(id) => (expandedId = id)}
      onReorder={route.reorderStatuses}
      onRemove={remove}
      data-iterative-status-list
      rowData={(status) => ({ 'data-iterative-status': status.id })}
      removeData={(status) => ({ 'data-iterative-status-delete': status.id })}
    >
      {#snippet row(status)}
        <span class="manager-iterative-status-label" title={nameOf(status)}>{nameOf(status)}</span>
        {#if duplicates.has(status.id)}
          <Chip tone="danger" data-iterative-duplicate-chip>
            {text('FABRICATE.Admin.Manager.Iterative.DuplicateName', 'Duplicate name')}
          </Chip>
        {/if}
        <span class="manager-iterative-status-facts">
          {#if status.maxStacks > 1}
            <Chip tone="neutral" data-iterative-status-stacks-chip>
              {interpolate(
                text('FABRICATE.Admin.Manager.Iterative.StatusStacksChip', 'Up to {count} stacks'),
                { count: status.maxStacks }
              )}
            </Chip>
          {/if}
          <span class="manager-iterative-status-usage" data-iterative-status-usage>
            {usageText(status)}
          </span>
        </span>
      {/snippet}
      {#snippet body(status)}
        <WorkpieceStatusRowBody
          {status}
          {statuses}
          systemName={route.systemName}
          {text}
          onUpdate={(patch) => route.updateStatus(status.id, patch)}
        />
      {/snippet}
      {#snippet footer()}
        <li class="manager-iterative-status-add">
          <Button
            role="dashed"
            fullWidth
            icon="fas fa-plus"
            data-iterative-add-status
            onclick={add}
          >
            {text('FABRICATE.Admin.Manager.Iterative.Statuses.Add', 'Add status')}
          </Button>
        </li>
      {/snippet}
    </SortableList>
    <p class="visually-hidden" aria-live="polite" data-iterative-statuses-status>
      {announcement}
    </p>
  </div>
</InspectorCard>

<style>
  .manager-iterative-statuses {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .manager-iterative-status-label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--fab-text);
    font-size: 0.8rem;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .manager-iterative-status-facts {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--fab-space-3);
    margin-left: auto;
  }

  .manager-iterative-status-usage {
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
    white-space: nowrap;
  }
</style>
