<!-- Svelte 5 runes mode -->
<!--
  RecipeBrowser is the library page: a search box and a paginated, status-badged list of recipes.
  It is prop-driven (the store state is threaded in by CraftingView) so it stays presentational
  and independently testable. The filters live in the left column, and the favourites, craftable,
  system and category values are read here only to word the empty state.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import SearchField from '../../components/SearchField.svelte';
  import Pagination from '../../components/Pagination.svelte';
  import RecipeListRow from './RecipeListRow.svelte';

  let {
    recipes = [],
    search = '',
    selectedRecipeId = null,
    totalCount = 0,
    pageIndex = 0,
    pageSize = 12,
    favouritesOnly = false,
    craftableOnly = false,
    systemFilter = null,
    categoryFilter = null,
    favouriteIds = [],
    favouritesLocked = false,
    worldClock = null,
    onSelect = null,
    onSearch = null,
    onAddToShoppingList = null,
    onToggleFavourite = null,
    onPageChange = null,
    onPageSizeChange = null,
  } = $props();

  const hasResults = $derived(Array.isArray(recipes) && recipes.length > 0);
  const isSearching = $derived(String(search ?? '').trim() !== '');
  // Any active filter (search or the three controls) switches the empty state to
  // the "no matches" copy rather than the "no recipes at all" copy.
  const isFiltering = $derived(
    isSearching ||
      favouritesOnly === true ||
      craftableOnly === true ||
      Boolean(systemFilter) ||
      Boolean(categoryFilter)
  );
  const favouriteSet = $derived(new Set(Array.isArray(favouriteIds) ? favouriteIds : []));
</script>

<section class="crafting-browser" data-crafting-browser>
  <header class="crafting-browser-header">
    <p class="crafting-browser-title">{localize('FABRICATE.App.Crafting.Browser.Title')}</p>
    <SearchField
      class="crafting-browser-search"
      value={search}
      onChange={(value) => onSearch?.(value)}
      placeholder={localize('FABRICATE.App.Crafting.Browser.SearchPlaceholder')}
      ariaLabel={localize('FABRICATE.App.Crafting.Browser.SearchLabel')}
    />
  </header>

  {#if hasResults}
    <div class="crafting-browser-list" role="list">
      {#each recipes as recipe (recipe.id)}
        <RecipeListRow
          {recipe}
          selected={recipe.id === selectedRecipeId}
          favourite={favouriteSet.has(recipe.id)}
          favouriteLocked={favouritesLocked}
          {worldClock}
          {onSelect}
          {onAddToShoppingList}
          {onToggleFavourite}
        />
      {/each}
    </div>
    <div class="crafting-browser-pagination">
      <Pagination
        {totalCount}
        {pageSize}
        {pageIndex}
        pageSizeOptions={[12, 24, 48]}
        onPageChange={(index) => onPageChange?.(index)}
        onPageSizeChange={(size) => onPageSizeChange?.(size)}
      />
    </div>
  {:else}
    <!-- Hand-rolled rather than `EmptyState note`, which the tab's other one-line empties use.
         The reason is a property of that variant rather than of this site: `note` declares
         `place-items: start` and `text-align: left` on itself, so a caller cannot restore a
         centred line through a wrapper. Here the sentence is a full-width centred 13px line
         standing in for the whole recipe column, and routed through `note` it would be a
         left-aligned 10px line in the top-left corner of it. `filtered` centres but keeps the
         dashed panel, which is the box the frame-move rule forbids. A centred one-line form
         would close it. `InventoryGrid` makes the same choice at the same rendered shape, and
         it carries its filtered/zero distinction the same way — in the text, through the
         ternary below, not in a variant on the box. -->
    <p class="crafting-browser-empty" data-crafting-browser-empty>
      {isFiltering
        ? localize('FABRICATE.App.Crafting.Browser.NoMatches')
        : localize('FABRICATE.App.Crafting.Browser.Empty')}
    </p>
  {/if}
</section>

<style>
  .crafting-browser {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    height: 100%;
    min-height: 0;
  }

  .crafting-browser-header {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .crafting-browser-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  /* The field's family basis is a toolbar width, which in this column would be its height. */
  .crafting-browser-header > :global(.crafting-browser-search) {
    flex: none;
    min-width: 0;
  }

  .crafting-browser-list {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    overflow-y: auto;
    padding-right: var(--fab-space-2xs);
  }

  .crafting-browser-empty {
    margin: 0;
    padding: var(--fab-space-4);
    text-align: center;
    font-size: 13px;
    color: var(--fab-text-muted);
  }

  .crafting-browser-pagination {
    flex: 0 0 auto;
  }
</style>
