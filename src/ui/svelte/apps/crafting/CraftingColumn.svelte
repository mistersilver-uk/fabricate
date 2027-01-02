<!-- Svelte 5 runes mode -->
<!--
  CraftingColumn is the crafting view's left column. On every page but the library it holds the
  pages a player can open and a Recipe library section (All recipes and one row per crafting
  system, each with how many of its recipes are craftable out of all). On the library it is a
  region named for the recipe filters: the Workshop row, a rule, then the filters, with no row
  marked current; the crafting system is then a filter, whose options keep their counts. On By
  component it is the Workshop row and `ByComponentColumn`, in a region named for the components.
  The pages are the shared `NavSidebar`'s labelled rows.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `screen` | `'workshop'` \| `'library'` \| `'favourites'` \| `'shopping'` \| `'newly'` \| `'crafted'` \| `'components'` \| `'search'` \| `'collection:<id>'` | `'workshop'` | the open page, marked as the current row; Search results has no row of its own, so it marks Workshop; the library and By component mark none |
  | `library` | `{ craftable, total, systems: { id, name, img, craftable, total }[] }` | `null` | the Recipe library section's counts; the system rows draw only with more than one system |
  | `favouriteCount` | number | `0` | the favourites the character can see, drawn on their row |
  | `newlyCount` | number | `0` | the recipes learned in the last 14 days of world time, drawn on their row |
  | `craftedCount` | number | `0` | the recipes the character has crafted and can see, drawn on their row |
  | `shoppingCount` | number | `0` | the shopping list's recipe count, drawn on its row |
  | `filters` | props for `CraftingFilters` | `{}` | spread onto the filters, which draw only on the library |
  | `collections` | `{ id, name, icon, colour, count }[]` | `[]` | the My collections rows, each counting the recipes the listing holds; a collection's page (`collection:<id>`) marks its row |
  | `canAddCollection` | boolean | `false` | draws the heading's New collection button |
  | `components` | props for `ByComponentColumn` | `null` | drawn on By component, whose row reads how many terms are ticked |

  Callbacks:
  - `onScreen(id)` — a page row was chosen; the host opens the page and closes a drawer.
  - `onLibrary(systemId)` — a Recipe library row was chosen: `null` for All recipes, else a system's id;
    the host opens the library, filtered to that system, and closes a drawer.
  - `onNewCollection()` — the heading's + button; the host opens the New collection dialog.
-->
<script>
  import IconButton from '../../components/IconButton.svelte';
  import NavSidebar from '../../components/NavSidebar.svelte';
  import { collectionScreen } from '../../../model/craftingScreens.js';
  import { localize } from '../../util/foundryBridge.js';
  import ByComponentColumn from './ByComponentColumn.svelte';
  import CraftingFilters from './CraftingFilters.svelte';

  let {
    screen = 'workshop',
    favouriteCount = 0,
    newlyCount = 0,
    craftedCount = 0,
    shoppingCount = 0,
    filters = {},
    components = null,
    library = null,
    collections = [],
    canAddCollection = false,
    onScreen = null,
    onNewCollection = null,
    onLibrary = null,
  } = $props();

  const PAGES = [
    { id: 'workshop', icon: 'fas fa-house', key: 'FABRICATE.App.Crafting.Column.Workshop' },
    { id: 'favourites', icon: 'fas fa-star', key: 'FABRICATE.App.Crafting.Column.Favourites' },
    {
      id: 'shopping',
      icon: 'fas fa-cart-shopping',
      key: 'FABRICATE.App.Crafting.Column.ShoppingList',
    },
    {
      id: 'newly',
      icon: 'fas fa-scroll',
      key: 'FABRICATE.App.Crafting.Column.Newly',
    },
    {
      id: 'crafted',
      icon: 'fas fa-clock-rotate-left',
      key: 'FABRICATE.App.Crafting.Column.Crafted',
    },
    { id: 'components', icon: 'fas fa-cubes', key: 'FABRICATE.App.Crafting.Column.ByComponent' },
  ];
  const ticked = $derived(components?.store?.componentPicks?.terms.length ?? 0);

  const COUNTED = {
    favourites: () => favouriteCount,
    shopping: () => shoppingCount,
    newly: () => newlyCount,
    crafted: () => craftedCount,
  };

  const markersOf = (id) => {
    if (COUNTED[id]) return [{ kind: 'count', value: COUNTED[id]() }];
    if (id !== 'components' || ticked === 0) return [];
    const value = localize('FABRICATE.App.Crafting.Column.Ticked', { count: ticked });
    return [{ kind: 'count', value }];
  };

  // Search results belong to the workshop's search field, so they keep its row marked.
  const rowOf = (page) => (page === 'search' ? 'workshop' : page);

  const counts = (craftable, total) => [
    {
      kind: 'count',
      value: `${craftable} / ${total}`,
      label: localize('FABRICATE.App.Crafting.Column.LibraryCountsName'),
    },
  ];
  const inLibrary = $derived(screen === 'library');
  const picking = $derived(screen === 'components' && Boolean(components?.store?.componentPicks));
  const regionLabel = $derived(
    inLibrary
      ? localize('FABRICATE.App.Crafting.Column.FiltersLabel')
      : localize('FABRICATE.App.Crafting.Column.Components')
  );
  const systemFilter = $derived(filters?.systemFilter ?? null);
  const libraryEntries = $derived(
    library
      ? [
          {
            id: 'library',
            domId: 'crafting-nav-library',
            hooks: { 'data-crafting-page-link': 'library' },
            icon: 'fas fa-layer-group',
            label: localize('FABRICATE.App.Crafting.Column.AllRecipes'),
            markers: counts(library.craftable, library.total),
            active: inLibrary && systemFilter === null,
            current: inLibrary && systemFilter === null ? 'page' : undefined,
            onSelect: () => onLibrary?.(null),
          },
        ]
      : []
  );
  // One row per system, only where there is more than one to tell apart.
  const systemEntries = $derived(
    (library?.systems ?? []).map((system) => ({
      id: `system-${system.id}`,
      domId: `crafting-nav-system-${system.id}`,
      hooks: { 'data-crafting-system-link': system.id },
      icon: 'fas fa-layer-group',
      img: system.img ?? '',
      label: system.name,
      markers: counts(system.craftable, system.total),
      active: inLibrary && systemFilter === system.id,
      current: inLibrary && systemFilter === system.id ? 'page' : undefined,
      onSelect: () => onLibrary?.(system.id),
    }))
  );

  const entries = $derived(
    PAGES.map(({ id, icon, key }) => ({
      id,
      domId: `crafting-nav-${id}`,
      hooks: { 'data-crafting-page-link': id },
      icon,
      label: localize(key),
      markers: markersOf(id),
      active: rowOf(screen) === id,
      current: rowOf(screen) === id ? 'page' : undefined,
      onSelect: () => onScreen?.(id),
    }))
  );

  const collectionEntries = $derived(
    collections.map((collection) => ({
      id: `collection-${collection.id}`,
      domId: `crafting-nav-collection-${collection.id}`,
      hooks: { 'data-crafting-collection-link': collection.id },
      icon: collection.icon,
      tint: collection.colour,
      label: collection.name,
      markers: [{ kind: 'count', value: collection.count }],
      active: screen === collectionScreen(collection.id),
      current: screen === collectionScreen(collection.id) ? 'page' : undefined,
      onSelect: () => onScreen?.(collectionScreen(collection.id)),
    }))
  );

  // The library's column is the way back and the filters, so it marks no row.
  const workshopOnly = $derived(
    entries
      .filter((entry) => entry.id === 'workshop')
      .map((entry) => ({ ...entry, active: false, current: undefined }))
  );
</script>

<div
  class="crafting-column"
  role={inLibrary || picking ? 'region' : undefined}
  aria-label={inLibrary || picking ? regionLabel : undefined}
>
  <NavSidebar label={localize('FABRICATE.App.Crafting.Column.Label')}>
    {#snippet content(rows)}
      {#if inLibrary || picking}
        {@render rows(workshopOnly)}
      {:else}
        {@render rows(entries)}
      {/if}
      {#if !inLibrary && !picking}
        <div
          class="crafting-column-heading"
          class:has-action={canAddCollection}
          data-crafting-collections-heading
        >
          <span>{localize('FABRICATE.App.Crafting.Collections.Heading')}</span>
          {#if canAddCollection}
            <IconButton
              role="ghost"
              size="24"
              icon="fas fa-plus"
              ariaLabel={localize('FABRICATE.App.Crafting.Collections.NewTitle')}
              data-crafting-collection-new=""
              onclick={() => onNewCollection?.()}
            />
          {/if}
        </div>
        {#if collectionEntries.length > 0}
          {@render rows(collectionEntries)}
        {:else}
          <p class="crafting-column-note" data-crafting-collections-none>
            {localize('FABRICATE.App.Crafting.Collections.ColumnEmpty')}
          </p>
        {/if}
      {/if}
      {#if library && !inLibrary && !picking}
        <div class="crafting-column-heading" data-crafting-library-heading>
          <span>{localize('FABRICATE.App.Crafting.Column.Library')}</span>
          <span>{localize('FABRICATE.App.Crafting.Column.LibraryCounts')}</span>
        </div>
        {@render rows(libraryEntries)}
        {#if systemEntries.length > 1}
          {@render rows(systemEntries)}
        {/if}
      {/if}
    {/snippet}
  </NavSidebar>

  {#if inLibrary}
    <div class="crafting-column-filters">
      <CraftingFilters {...filters} />
    </div>
  {:else if picking}
    <div class="crafting-column-filters is-picker">
      <ByComponentColumn {...components} />
    </div>
  {/if}
</div>

<style>
  .crafting-column {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-4);
    padding: var(--fab-space-3);
  }

  /* The shared nav fills and scrolls its rail; here it is only as tall as its rows. */
  .crafting-column > :global(.manager-nav) {
    flex: 0 0 auto;
    min-height: 0;
    overflow: visible;
  }

  .crafting-column-heading {
    display: flex;
    justify-content: space-between;
    gap: var(--fab-space-2);
    padding: var(--fab-space-3) var(--fab-space-2) var(--fab-space-1);
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fab-text-muted);
  }

  .crafting-column-heading.has-action {
    align-items: center;
    padding-block: var(--fab-space-1) 0;
  }

  .crafting-column-note {
    margin: 0;
    padding: 0 var(--fab-space-2);
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .crafting-column-filters {
    padding: var(--fab-space-3) var(--fab-space-1) 0;
    border-top: 1px solid var(--fab-border);
  }

  /* The picker's search hint and tree names need the width, so it drops the filters' inset and
     takes one step of the column's own, leaving the column's edge a 2-step margin. */
  .crafting-column-filters.is-picker {
    margin-inline: calc(-1 * var(--fab-space-1));
    padding-inline: 0;
  }
</style>
