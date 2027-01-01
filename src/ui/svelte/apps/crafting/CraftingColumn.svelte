<!-- Svelte 5 runes mode -->
<!--
  CraftingColumn is the crafting view's left column: the pages a player can open, then the recipe
  filters while the library is open. The pages are the shared `NavSidebar`'s labelled rows.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `screen` | `'library'` \| `'favourites'` \| `'shopping'` | `'library'` | the open page, marked as the current row |
  | `favouriteCount` | number | `0` | the favourites the character can see, drawn on their row |
  | `shoppingCount` | number | `0` | the shopping list's recipe count, drawn on its row |
  | `filters` | props for `CraftingFilters` | `{}` | spread onto the filters, which draw only on the library |

  Callbacks:
  - `onScreen(id)` — a page row was chosen; the host opens the page and closes a drawer.
-->
<script>
  import NavSidebar from '../../components/NavSidebar.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import CraftingFilters from './CraftingFilters.svelte';

  let {
    screen = 'library',
    favouriteCount = 0,
    shoppingCount = 0,
    filters = {},
    onScreen = null,
  } = $props();

  const PAGES = [
    { id: 'library', icon: 'fas fa-layer-group', key: 'FABRICATE.App.Crafting.Column.AllRecipes' },
    { id: 'favourites', icon: 'fas fa-star', key: 'FABRICATE.App.Crafting.Column.Favourites' },
    {
      id: 'shopping',
      icon: 'fas fa-cart-shopping',
      key: 'FABRICATE.App.Crafting.Column.ShoppingList',
    },
  ];

  const COUNTED = {
    favourites: () => favouriteCount,
    shopping: () => shoppingCount,
  };

  const entries = $derived(
    PAGES.map(({ id, icon, key }) => ({
      id,
      domId: `crafting-nav-${id}`,
      hooks: { 'data-crafting-page-link': id },
      icon,
      label: localize(key),
      markers: COUNTED[id] ? [{ kind: 'count', value: COUNTED[id]() }] : [],
      active: screen === id,
      current: screen === id ? 'page' : undefined,
      onSelect: () => onScreen?.(id),
    }))
  );
</script>

<div class="crafting-column">
  <NavSidebar label={localize('FABRICATE.App.Crafting.Column.Label')}>
    {#snippet content(rows)}
      {@render rows(entries)}
    {/snippet}
  </NavSidebar>

  {#if screen === 'library'}
    <div class="crafting-column-filters">
      <CraftingFilters {...filters} />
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

  .crafting-column-filters {
    padding: var(--fab-space-3) var(--fab-space-1) 0;
    border-top: 1px solid var(--fab-border);
  }
</style>
