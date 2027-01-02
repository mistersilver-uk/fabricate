<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the crafting view's own no-match state, reused by the library and the scope pages, not a primitive for other screens -->
<!--
  FilterNoMatch is what a recipe list says when its search and filters leave nothing: the shared
  no-state panel with one row per narrowing that would bring recipes back, each with how many it
  would list, and Clear everything. With no such row it says nothing you know matches.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `suggestions` | `filterSuggestions`' answer | `[]` | the narrowings to offer, each `{ tag, count }` |
  | `query` | string | `''` | the search text, which the search suggestion quotes |

  Callbacks:
  - `onRemove(tag)` — a suggestion row was pressed.
  - `onClearEverything()` — Clear everything was pressed.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Button from '../../components/Button.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import EmptyState from '../../components/EmptyState.svelte';

  let { suggestions = [], query = '', onRemove, onClearEverything } = $props();

  const SHOW_KEYS = Object.freeze({
    favourites: 'FABRICATE.App.Crafting.Filters.None.DropFavourites',
  });
  const KIND_KEYS = Object.freeze({
    ready: 'FABRICATE.App.Crafting.Filters.None.DropReady',
    system: 'FABRICATE.App.Crafting.Filters.None.DropSystem',
    category: 'FABRICATE.App.Crafting.Filters.None.DropCategory',
    term: 'FABRICATE.App.Crafting.Filters.None.DropComponents',
    time: 'FABRICATE.App.Crafting.Filters.None.DropTime',
  });

  function wordsOf(tag) {
    if (tag.kind === 'search') {
      return localize('FABRICATE.App.Crafting.Filters.None.DropSearch', { query: query.trim() });
    }
    return localize(tag.kind === 'show' ? SHOW_KEYS[tag.id] : KIND_KEYS[tag.kind]);
  }
  const countOf = (count) =>
    count === 1
      ? localize('FABRICATE.App.Crafting.Browser.CountOne')
      : localize('FABRICATE.App.Crafting.Browser.Count', { count });
  const rows = $derived(
    suggestions.map(({ tag, count }) => ({
      id: `${tag.kind}:${tag.id ?? ''}`,
      label: wordsOf(tag),
      note: countOf(count),
      onSelect: () => onRemove?.(tag),
    }))
  );
  const hint = $derived(
    suggestions.length > 0
      ? localize('FABRICATE.App.Crafting.Filters.None.Hint')
      : localize('FABRICATE.App.Crafting.Filters.None.HintNone')
  );
</script>

<EmptyState
  icon="fas fa-filter-circle-xmark"
  title={localize('FABRICATE.App.Crafting.Filters.None.Title')}
  {hint}
  contextClass="crafting-filter-none"
  data-crafting-filter-none=""
>
  {#if rows.length > 0}
    <ul class="crafting-filter-none-rows">
      {#each rows as row (row.id)}
        <li>
          <ListRow
            name={row.label}
            detail={row.note}
            detailAlign="end"
            density="default"
            onOpen={row.onSelect}
            openProps={{ 'data-empty-suggestion': row.id }}
          />
        </li>
      {/each}
    </ul>
  {/if}
  <Button
    icon="fas fa-rotate-left"
    data-crafting-clear-everything=""
    onclick={() => onClearEverything?.()}
  >
    {localize('FABRICATE.App.Crafting.Filters.None.ClearEverything')}
  </Button>
</EmptyState>

<style>
  .crafting-filter-none-rows {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    width: 360px;
    max-width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
