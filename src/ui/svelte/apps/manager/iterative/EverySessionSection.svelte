<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard, SortableList, EmptyState and Button for the Sessions screen's Every session card rather than offered as a vocabulary member -->
<!--
  The Every session card of the Sessions screen: the effects applied in order after each session, as
  an ordered list of always-open rows with the adder and the empty state. Edits apply as they are
  made through the route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `route` | the `iterativeRouteModel` instance | — | the effects, the counters, actions, statuses and circumstances they read, and the writes |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - Rows carry no disclosure and no summary: order is the meaning, and every body is open.
  - Deleting an effect asks nothing, because nothing else names it; it is announced through the card's own live
    region and hands focus to the next row's remove control, the previous one's, or the adder.
  - A row is named by its description, else its change in words, never its stored id.
  - With no counter to change the adder is off, because an effect needs one.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import SortableList from '../../../components/SortableList.svelte';
  import { circumstancesOn as readsOn } from '../../../../../systems/iterative/circumstanceAdvance.js';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';
  import { interpolate } from '../checks/checksCopy.js';

  import EverySessionBody from './EverySessionBody.svelte';
  import { everySessionName } from './everySessionName.js';
  import { focusAfterLibraryDelete } from './libraryRowFocus.js';

  let { route, text = (_key, fallback) => fallback } = $props();

  const entries = $derived(route.everySession);
  const labelled = (list) => list.map(({ id, label }) => ({ id, label: label || id }));
  const counters = $derived(labelled(route.counters));
  const actions = $derived(labelled(route.actions));
  const statuses = $derived(labelled(route.statuses));
  const circumstances = $derived(
    labelled(
      arrayOrEmpty(route.circumstances?.list).filter((entry) => typeof entry?.id === 'string')
    )
  );
  const circumstancesOn = $derived(readsOn({ circumstances: route.circumstances }));
  const nameOf = (entry) => everySessionName(entry, counters, text);

  let card = $state(null);
  let announcement = $state('');

  async function remove(entry) {
    const index = entries.indexOf(entry);
    const name = nameOf(entry);
    if (!(await route.deleteEverySession(entry.id))) return;
    announcement = '';
    await tick();
    announcement = interpolate(
      text('FABRICATE.Admin.Manager.Iterative.EverySession.Deleted', '{name} deleted.'),
      { name }
    );
    focusAfterLibraryDelete(
      card,
      {
        rowSelector: '[data-iterative-every-session]',
        adderSelector: '[data-iterative-add-every-session]',
        handle: '[data-sortable-remove]',
      },
      index
    );
  }
</script>

<InspectorCard class="manager-iterative-sessions-card" data-iterative-every-session-card="">
  {#snippet title()}{text(
      'FABRICATE.Admin.Manager.Iterative.EverySession.Title',
      'Every session'
    )}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Iterative.EverySession.Lede',
      'Applied in order after each session.'
    )}{/snippet}
  <div class="manager-iterative-every-session" bind:this={card}>
    {#if entries.length === 0}
      <EmptyState
        inline
        hint={text(
          'FABRICATE.Admin.Manager.Iterative.EverySession.Empty',
          'Nothing happens between sessions. Counters change only through actions.'
        )}
        data-iterative-every-session-empty
      />
    {/if}
    <SortableList
      items={entries}
      itemLabel={nameOf}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.EverySession.Title', 'Every session')}
      numbered
      removable
      reorderable
      alwaysOpen
      onReorder={route.reorderEverySession}
      onRemove={remove}
      data-iterative-every-session-list
      rowData={(entry) => ({ 'data-iterative-every-session': entry.id })}
      removeData={(entry) => ({ 'data-iterative-every-session-remove': entry.id })}
    >
      {#snippet body(entry)}
        <EverySessionBody
          {entry}
          {counters}
          {actions}
          {statuses}
          {circumstances}
          {circumstancesOn}
          {text}
          onUpdate={(patch) => route.updateEverySession(entry.id, patch)}
        />
      {/snippet}
      {#snippet footer()}
        <li>
          <Button
            role="dashed"
            fullWidth
            icon="fas fa-plus"
            disabled={counters.length === 0}
            data-iterative-add-every-session
            onclick={route.addEverySession}
          >
            {text('FABRICATE.Admin.Manager.Iterative.EverySession.Add', 'Add every-session effect')}
          </Button>
        </li>
      {/snippet}
    </SortableList>
    <p class="visually-hidden" aria-live="polite" data-iterative-every-session-status>
      {announcement}
    </p>
  </div>
</InspectorCard>

<style>
  .manager-iterative-every-session {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
</style>
