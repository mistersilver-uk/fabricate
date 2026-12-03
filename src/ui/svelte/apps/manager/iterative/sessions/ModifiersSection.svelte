<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard, SortableList, EmptyState and Button for the Sessions screen's Modifiers card rather than offered as a vocabulary member -->
<!--
  The Modifiers card of the Sessions screen: the system's Action Adjustments as an ordered list of
  always-open rows, with the adder and the empty state. Edits apply as they are made through the
  route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `route` | the `iterativeRouteModel` instance | — | the Modifiers, what they may name, and the writes |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Rows carry no disclosure: every body is open, because the body is the subject.
  - Adding a Modifier focuses and selects its name.
  - Deleting a Modifier asks nothing, because nothing else names it; it is announced through the
    card's own live region and hands focus to the next row's remove control, the previous one's,
    or the adder.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../../components/Button.svelte';
  import EmptyState from '../../../../components/EmptyState.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import SortableList from '../../../../components/SortableList.svelte';
  import { interpolate } from '../../checks/checksCopy.js';

  import { actionCategoryNames } from '../actionCategories.js';
  import { focusAfterLibraryDelete, focusRowName } from '../libraryRowFocus.js';
  import { ruleCircumstances } from '../ruleCircumstances.js';
  import ModifierRowBody from './ModifierRowBody.svelte';
  import { libraryEntryFaults } from './libraryEntryFaults.js';

  let { route, text = (_key, fallback) => fallback } = $props();

  const entries = $derived(route.actionAdjustments);
  const labelled = (list) => list.map(({ id, label }) => ({ id, label: label || id }));
  const counters = $derived(labelled(route.counters));
  const actions = $derived(labelled(route.actions));
  const statuses = $derived(labelled(route.statuses));
  const categories = $derived(actionCategoryNames(route.actions));
  const recipeValues = $derived(labelled(route.recipeValues));
  const circumstanceReads = $derived(ruleCircumstances(route.circumstances));
  const marks = $derived(libraryEntryFaults(route.system, 'actionAdjustment'));
  const nameOf = (entry) =>
    entry.name || text('FABRICATE.Admin.Manager.Iterative.Modifiers.Unnamed', 'Unnamed modifier');

  let card = $state(null);
  let announcement = $state('');

  async function add() {
    const id = await route.addModifier();
    if (!id) return;
    await tick();
    focusRowName(card, `[data-iterative-modifier-name="${id}"]`);
  }

  async function remove(entry) {
    const index = entries.indexOf(entry);
    const name = nameOf(entry);
    if (!(await route.deleteModifier(entry.id))) return;
    announcement = '';
    await tick();
    announcement = interpolate(
      text('FABRICATE.Admin.Manager.Iterative.Modifiers.Deleted', '{name} deleted.'),
      { name }
    );
    focusAfterLibraryDelete(
      card,
      {
        rowSelector: '[data-iterative-modifier]',
        adderSelector: '[data-iterative-add-modifier]',
        handle: '[data-sortable-remove]',
      },
      index
    );
  }
</script>

<InspectorCard class="manager-iterative-sessions-card" data-iterative-modifiers-card="">
  {#snippet title()}{text(
      'FABRICATE.Admin.Manager.Iterative.Modifiers.Title',
      'Modifiers'
    )}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Iterative.Modifiers.Note',
      'A modifier changes what actions cost, or how much they move a counter, while its rules hold.'
    )}
    {text(
      'FABRICATE.Admin.Manager.Iterative.Modifiers.OrderNote',
      'Increases and decreases apply before multipliers, whatever the order.'
    )}{/snippet}
  <div class="manager-iterative-modifiers" bind:this={card}>
    {#if entries.length === 0}
      <EmptyState
        inline
        hint={text(
          'FABRICATE.Admin.Manager.Iterative.Modifiers.Empty',
          'No modifiers yet. Every cost and effect is exactly what its action says.'
        )}
        data-iterative-modifiers-empty
      />
    {/if}
    <SortableList
      items={entries}
      itemLabel={nameOf}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.Modifiers.Title', 'Modifiers')}
      removable
      alwaysOpen
      onReorder={route.reorderModifiers}
      onRemove={remove}
      data-iterative-modifier-list
      rowData={(entry) => ({ 'data-iterative-modifier': entry.id })}
      removeData={(entry) => ({ 'data-iterative-modifier-remove': entry.id })}
    >
      {#snippet body(entry)}
        <ModifierRowBody
          {entry}
          {counters}
          {actions}
          {statuses}
          {categories}
          circumstances={circumstanceReads.list}
          circumstancesOn={circumstanceReads.on}
          {recipeValues}
          marks={marks.get(entry.id) ?? []}
          {text}
          onUpdate={(patch) => route.updateModifier(entry.id, patch)}
        />
      {/snippet}
      {#snippet footer()}
        <li>
          <Button
            role="dashed"
            fullWidth
            icon="fas fa-plus"
            data-iterative-add-modifier
            onclick={add}
          >
            {text('FABRICATE.Admin.Manager.Iterative.Modifiers.Add', 'Add modifier')}
          </Button>
        </li>
      {/snippet}
    </SortableList>
    <p class="visually-hidden" aria-live="polite" data-iterative-modifiers-status>
      {announcement}
    </p>
  </div>
</InspectorCard>

<style>
  .manager-iterative-modifiers {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
</style>
