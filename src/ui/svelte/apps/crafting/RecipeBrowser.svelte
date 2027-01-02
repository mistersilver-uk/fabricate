<!-- Svelte 5 runes mode -->
<!--
  RecipeBrowser is the library page: a heading, a search box, a count and one scrolling list of
  status-badged recipes, in two columns when the page is wide enough. It is prop-driven, so it
  stays presentational and independently testable; the filters live in the left column, and whether
  one narrows the list is read here only to word the empty state.

  The list is drawn in batches: a first batch of at least 50 rows, then more as the scroller nears
  its end. `recipes` is the whole visible list, and counts, keys and `ensureRendered(index)` work
  on indexes into it, drawn or not.

  Props:
  | prop | contract |
  | --- | --- |
  | `recipes` | every visible recipe, in order |
  | `totalCount` | recipes before any filter or search, for "N of M recipes" |
  | `filtering` | whether a filter narrows the list, which words the empty state as no matches |
  | `tags`, `tagSystems`, `tagCategories` | the active filters as removable tags, and the names they read |
  | `suggestions` | what to take off to bring recipes back, for the no-match state; read only while nothing matches |
  | `showTime` | whether each row states its time, which a time filter asks for |
  | `resetToken` | a value that changes when a filter or search changes: the list starts over |
  | `shoppingIds` / `onRemoveFromShoppingList` | recipe ids on the shopping list, whose cart button takes them off again |
  | `onRemoveFilter(tag)` / `onClearFilters()` | a tag, or a suggestion, was removed; everything was cleared |
  | `renderedRows` / `onRenderedChange` | rows drawn so far, so a returning page draws as many again |
-->
<script>
  import { tick, untrack } from 'svelte';
  import { localize } from '../../util/foundryBridge.js';
  import SearchField from '../../components/SearchField.svelte';
  import { nextActiveIndex } from '../../util/listboxNavigation.js';
  import ActiveFilterTags from './ActiveFilterTags.svelte';
  import FilterNoMatch from './FilterNoMatch.svelte';
  import RecipeListRow from './RecipeListRow.svelte';
  import { clampRendered, nearEnd, renderedThrough, BATCH_STEP } from './recipeListWindow.js';

  let {
    recipes = [],
    search = '',
    selectedRecipeId = null,
    totalCount = 0,
    filtering = false,
    tags = [],
    tagSystems = [],
    tagCategories = [],
    suggestions = [],
    showTime = false,
    favouriteIds = [],
    favouritesLocked = false,
    shoppingIds = [],
    worldClock = null,
    systemImages = {},
    resetToken = 0,
    renderedRows = 0,
    onRenderedChange = null,
    onSelect = null,
    onSearch = null,
    onRemoveFilter = null,
    onClearFilters = null,
    onAddToShoppingList = null,
    onRemoveFromShoppingList = null,
    onToggleFavourite = null,
  } = $props();

  let list = $state(null);
  let section = $state(null);
  let rendered = $state(untrack(() => renderedRows));

  const total = $derived(Array.isArray(recipes) ? recipes.length : 0);
  const drawn = $derived(clampRendered(rendered, total));
  const shown = $derived(recipes.slice(0, drawn));
  const hasResults = $derived(total > 0);
  // The search or any filter switches the empty state to the "no matches" copy rather than the
  // "no recipes at all" copy.
  const isFiltering = $derived(filtering === true || String(search ?? '').trim() !== '');
  const clearable = $derived(
    tags.length > 1 || String(search ?? '').trim() !== '' || tags.some((tag) => tag.kind === 'show')
  );
  const favouriteSet = $derived(new Set(Array.isArray(favouriteIds) ? favouriteIds : []));
  const shoppingSet = $derived(new Set(Array.isArray(shoppingIds) ? shoppingIds : []));
  // Built when the list changes, so a key press finds its row without scanning the list.
  const indexById = $derived(new Map(recipes.map((recipe, index) => [recipe.id, index])));
  const countText = $derived(
    total < totalCount
      ? localize('FABRICATE.App.Crafting.Browser.CountOf', { count: total, total: totalCount })
      : total === 1
        ? localize('FABRICATE.App.Crafting.Browser.CountOne')
        : localize('FABRICATE.App.Crafting.Browser.Count', { count: total })
  );

  // A changed token is a changed filter or search: back to the first batch, at the top.
  let observedToken = untrack(() => resetToken);
  $effect.pre(() => {
    const token = resetToken;
    if (token === observedToken) return;
    observedToken = token;
    untrack(() => {
      rendered = 0;
      if (list) list.scrollTop = 0;
    });
  });

  $effect(() => {
    onRenderedChange?.(drawn);
  });

  function growIfNearEnd() {
    if (list && drawn < total && nearEnd(list)) rendered = drawn + BATCH_STEP;
  }

  // A tall window may not fill after a batch, so each batch is followed by the same check.
  $effect(() => {
    void shown.length;
    growIfNearEnd();
  });

  /** Draw enough rows for the row at `index`; call before scrolling to it. */
  export function ensureRendered(index) {
    rendered = renderedThrough(drawn, index, total);
  }

  const rowButton = (index) => list?.children[index]?.querySelector('.crafting-recipe-row-main');

  async function focusRow(index) {
    ensureRendered(index);
    await tick();
    rowButton(index)?.focus();
  }

  function searchInput() {
    return section?.querySelector('.crafting-browser-search input') ?? null;
  }

  // A pressed suggestion row is gone once its narrowing is, so focus stays on the count that announces the result.
  async function removeSuggested(tag) {
    onRemoveFilter?.(tag);
    await tick();
    section?.querySelector('[data-crafting-browser-count]')?.focus();
  }

  // Everything cleared leaves nothing to stay on, so the search takes focus.
  async function clearEverything() {
    onClearFilters?.();
    await tick();
    searchInput()?.focus();
  }

  // Down from the search enters the list; Up and Down step one row in reading order, and Up from
  // the first row returns to the search.
  function onKeydown(event) {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const row = event.target?.closest?.('[data-recipe-id]');
    if (!row) {
      if (event.key === 'ArrowDown' && hasResults && event.target === searchInput()) {
        event.preventDefault();
        void focusRow(0);
      }
      return;
    }
    const index = indexById.get(row.dataset.recipeId);
    if (index === undefined) return;
    event.preventDefault();
    if (event.key === 'ArrowUp' && index === 0) {
      searchInput()?.focus();
      return;
    }
    if (event.key === 'ArrowDown' && index === total - 1) return;
    void focusRow(nextActiveIndex(index, total, event.key));
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<section class="crafting-browser" data-crafting-browser bind:this={section} onkeydown={onKeydown}>
  <header class="crafting-browser-header">
    <h2 class="crafting-browser-title">{localize('FABRICATE.App.Crafting.Column.AllRecipes')}</h2>
    <SearchField
      class="crafting-browser-search"
      value={search}
      onChange={(value) => onSearch?.(value)}
      placeholder={localize('FABRICATE.App.Crafting.Browser.SearchPlaceholder')}
      ariaLabel={localize('FABRICATE.App.Crafting.Browser.SearchLabel')}
    >
      {#snippet countLabel()}
        <kbd class="crafting-browser-key" aria-hidden="true">/</kbd>
      {/snippet}
    </SearchField>
    <ActiveFilterTags
      {tags}
      systems={tagSystems}
      categories={tagCategories}
      {clearable}
      onRemove={onRemoveFilter}
      onClearAll={clearEverything}
    />
    <p
      class="crafting-browser-count"
      aria-live="polite"
      aria-atomic="true"
      data-crafting-browser-count
      tabindex="-1"
      data-keyboard-focus="true"
      data-chip-remove-fallback
    >
      {countText}
    </p>
  </header>

  {#if hasResults}
    <div
      class="crafting-browser-list"
      role="list"
      data-crafting-browser-list
      bind:this={list}
      onscroll={growIfNearEnd}
    >
      {#each shown as recipe (recipe.id)}
        <RecipeListRow
          {recipe}
          selected={recipe.id === selectedRecipeId}
          favourite={favouriteSet.has(recipe.id)}
          favouriteLocked={favouritesLocked}
          inShoppingList={shoppingSet.has(recipe.id)}
          {worldClock}
          {showTime}
          systemImg={systemImages[recipe.systemId] ?? null}
          {onSelect}
          {onAddToShoppingList}
          {onRemoveFromShoppingList}
          {onToggleFavourite}
        />
      {/each}
    </div>
  {:else if isFiltering}
    <div class="crafting-browser-none" data-crafting-browser-empty>
      <FilterNoMatch
        {suggestions}
        query={search}
        onRemove={removeSuggested}
        onClearEverything={clearEverything}
      />
    </div>
  {:else}
    <p class="crafting-browser-empty" data-crafting-browser-empty>
      {localize('FABRICATE.App.Crafting.Browser.Empty')}
    </p>
  {/if}
</section>

<style>
  /* The size container for the list's columns, so they follow the page's width and not the
     window's: an open details pane narrows the page and the list falls back to one column. */
  .crafting-browser {
    container-type: inline-size;
    container-name: crafting-library;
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
    border: 0;
    font-family: var(--fab-font-serif);
    font-size: 18px;
    font-weight: 600;
  }

  .crafting-browser-count {
    margin: 0;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  /* The field's family basis is a toolbar width, which in this column would be its height. */
  .crafting-browser-header > :global(.crafting-browser-search) {
    flex: none;
    min-width: 0;
  }

  .crafting-browser-key {
    padding: 0 var(--fab-space-chip);
    border: 1px solid var(--fab-border);
    border-radius: 6px;
    font: inherit;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .crafting-browser-list {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: var(--fab-space-2);
    overflow-y: auto;
    padding-right: var(--fab-space-2xs);
  }

  @container crafting-library (min-width: 720px) {
    .crafting-browser-list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  /* The prototype's no-state card is a centred card, not a page-wide band. */
  .crafting-browser-none {
    width: 100%;
    max-width: 460px;
    margin-inline: auto;
  }

  .crafting-browser-empty {
    margin: 0;
    padding: var(--fab-space-4);
    text-align: center;
    font-size: 13px;
    color: var(--fab-text-muted);
  }
</style>
