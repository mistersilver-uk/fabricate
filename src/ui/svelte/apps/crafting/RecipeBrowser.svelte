<!-- Svelte 5 runes mode -->
<!--
  RecipeBrowser is the library page: a heading, a search box with its Sort and group button, a
  count and one `RecipeGroupList` of status-badged recipes, sorted and grouped as `arrangement`
  says. It is prop-driven; the filters live in the left column, and whether one narrows the list
  is read here only to word the empty state. `recipes` is the whole filtered list, and the count
  and `ensureRendered(index)` work on indexes into it, drawn or not.

  Props:
  | prop | contract |
  | --- | --- |
  | `recipes` | every visible recipe, in order |
  | `totalCount` | recipes before any filter or search, for "N of M recipes" |
  | `filtering` | whether a filter narrows the list, which words the empty state as no matches |
  | `tags`, `tagSystems`, `tagCategories` | the active filters as removable tags, and the names they read, which also head the groups |
  | `tagCategoryShape` | the category tree's shape, whose rows a category tag names |
  | `arrangement` | the store's `{ sort, group, folds, setSort, setGroup, setFolded }`, or null for A to Z ungrouped |
  | `suggestions` | what to take off to bring recipes back, for the no-match state; read only while nothing matches |
  | `componentSuggestions` | up to three components the search text names, each `{ id, name, count }`, offered as a filter |
  | `showTime` | whether each row states its time, which a time filter asks for |
  | `resetToken` | a value that changes when a filter or search changes: the list starts over |
  | `shoppingIds` / `onRemoveFromShoppingList` | recipe ids on the shopping list, whose cart button takes them off again |
  | `onPickComponent(id)` | a suggested component was chosen as a filter; the search empties and focus returns to it |
  | `onRemoveFilter(tag)` / `onClearFilters()` | a tag, or a suggestion, was removed; everything was cleared |
  | `renderedRows` / `onRenderedChange` | rows drawn so far, so a returning page draws as many again |
-->
<script>
  import { tick } from 'svelte';
  import { localize } from '../../util/foundryBridge.js';
  import SearchField from '../../components/SearchField.svelte';
  import Chip from '../../components/Chip.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import { LIBRARY_SORTS, groupRecipes, sortRecipes } from '../../../model/craftingLibraryOrder.js';
  import ActiveFilterTags from './ActiveFilterTags.svelte';
  import FilterNoMatch from './FilterNoMatch.svelte';
  import RecipeArrangePanel from './RecipeArrangePanel.svelte';
  import RecipeGroupList from './RecipeGroupList.svelte';
  import RecipeListRow from './RecipeListRow.svelte';

  let {
    recipes = [],
    search = '',
    selectedRecipeId = null,
    totalCount = 0,
    filtering = false,
    tags = [],
    tagSystems = [],
    tagCategories = [],
    tagCategoryShape = null,
    arrangement = null,
    suggestions = [],
    componentSuggestions = [],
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
    onPickComponent = null,
    onRemoveFilter = null,
    onClearFilters = null,
    onAddToShoppingList = null,
    onRemoveFromShoppingList = null,
    onToggleFavourite = null,
  } = $props();

  let list = $state(null);
  let section = $state(null);
  let arrangeOpen = $state(false);
  const uid = $props.id();
  const arrangeId = `${uid}-arrange`;

  const total = $derived(Array.isArray(recipes) ? recipes.length : 0);
  const sort = $derived(arrangement?.sort ?? 'name');
  const groups = $derived(
    groupRecipes(sortRecipes(recipes, sort, favouriteIds), arrangement?.group ?? 'none', {
      systems: tagSystems,
      categories: tagCategories,
    })
  );
  const readinessFiltered = $derived(
    tags.some((tag) => tag.kind === 'show' && tag.id !== 'favourites')
  );
  const hasResults = $derived(total > 0);
  // The search or any filter switches the empty state to the "no matches" copy rather than the
  // "no recipes at all" copy.
  const isFiltering = $derived(filtering === true || String(search ?? '').trim() !== '');
  const clearable = $derived(
    tags.length > 1 || String(search ?? '').trim() !== '' || tags.some((tag) => tag.kind === 'show')
  );
  const favouriteSet = $derived(new Set(Array.isArray(favouriteIds) ? favouriteIds : []));
  const shoppingSet = $derived(new Set(Array.isArray(shoppingIds) ? shoppingIds : []));
  const countText = $derived(
    total < totalCount
      ? localize('FABRICATE.App.Crafting.Browser.CountOf', { count: total, total: totalCount })
      : total === 1
        ? localize('FABRICATE.App.Crafting.Browser.CountOne')
        : localize('FABRICATE.App.Crafting.Browser.Count', { count: total })
  );

  /** Draw the row of `recipes[index]`, opening its group; call before scrolling to it. */
  export function ensureRendered(index) {
    const id = recipes[index]?.id;
    if (id !== undefined) list?.reveal(id);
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

  const recipeWords = (count) =>
    localize(
      count === 1
        ? 'FABRICATE.App.Crafting.Components.RecipesOne'
        : 'FABRICATE.App.Crafting.Components.Recipes',
      { count }
    );
  const chipName = (suggestion) =>
    localize('FABRICATE.App.Crafting.Browser.SuggestedName', {
      name: localize('FABRICATE.App.Crafting.Components.TagComponent', { name: suggestion.name }),
      recipes: recipeWords(suggestion.count),
    });

  // The offers are said once, after typing pauses, as one polite message and not once per key.
  const SUGGEST_PAUSE_MS = 500;
  let suggestionStatus = $state('');
  $effect(() => {
    const offered = componentSuggestions.map(chipName);
    if (offered.length === 0) {
      suggestionStatus = '';
      return undefined;
    }
    const timer = setTimeout(() => {
      suggestionStatus = localize('FABRICATE.App.Crafting.Browser.SuggestedStatus', {
        offers: offered.join('; '),
      });
    }, SUGGEST_PAUSE_MS);
    return () => clearTimeout(timer);
  });

  // The text the suggestion answered is gone once it is chosen, so the search takes focus again.
  async function pickComponent(id) {
    onPickComponent?.(id);
    await tick();
    searchInput()?.focus();
  }

  // Everything cleared leaves nothing to stay on, so the search takes focus.
  async function clearEverything() {
    onClearFilters?.();
    await tick();
    searchInput()?.focus();
  }

  // Down from the search enters the list, and Up from its top returns here.
  function onKeydown(event) {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowDown' && hasResults && event.target === searchInput()) {
      event.preventDefault();
      void list?.focusEntry(0);
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<section class="crafting-browser" data-crafting-browser bind:this={section} onkeydown={onKeydown}>
  <header class="crafting-browser-header">
    <h2 class="crafting-browser-title">{localize('FABRICATE.App.Crafting.Column.AllRecipes')}</h2>
    <div class="crafting-browser-searchbar">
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
      {#if arrangement}
        <IconButton
          id={arrangeId}
          icon="fas fa-arrow-down-wide-short"
          ariaLabel={localize('FABRICATE.App.Crafting.Scope.Arrange')}
          data-crafting-arrange=""
          aria-haspopup="dialog"
          aria-expanded={arrangeOpen}
          onclick={() => (arrangeOpen = !arrangeOpen)}
        />
      {/if}
    </div>
    {#if componentSuggestions.length > 0}
      <div class="crafting-browser-suggest" data-crafting-component-suggestions>
        <span class="crafting-browser-suggest-label">
          {localize('FABRICATE.App.Crafting.Browser.OrFilterBy')}
        </span>
        {#each componentSuggestions as suggestion (suggestion.id)}
          <Chip
            tag="button"
            density="action"
            icon="fas fa-cubes"
            truncate
            ariaLabel={chipName(suggestion)}
            title={chipName(suggestion)}
            data-crafting-component-suggestion={suggestion.id}
            onclick={() => pickComponent(suggestion.id)}
          >
            {localize('FABRICATE.App.Crafting.Components.TagComponent', { name: suggestion.name })}
            <span class="crafting-browser-suggest-count">{suggestion.count}</span>
          </Chip>
        {/each}
      </div>
    {/if}
    <div class="visually-hidden" role="status" aria-live="polite" data-crafting-suggest-status>
      {suggestionStatus}
    </div>
    <ActiveFilterTags
      {tags}
      systems={tagSystems}
      categoryShape={tagCategoryShape}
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
    <RecipeGroupList
      bind:this={list}
      class="crafting-browser-list"
      {groups}
      folds={arrangement?.folds ?? []}
      craftableCounts={!readinessFiltered}
      {resetToken}
      {renderedRows}
      {onRenderedChange}
      onFold={(key, folded) => arrangement?.setFolded(key, folded)}
      onExitTop={() => searchInput()?.focus()}
      data-crafting-browser-list
    >
      {#snippet row(recipe, group)}
        <RecipeListRow
          {recipe}
          selected={recipe.id === selectedRecipeId}
          favourite={favouriteSet.has(recipe.id)}
          favouriteLocked={favouritesLocked}
          inShoppingList={shoppingSet.has(recipe.id)}
          {worldClock}
          showTime={showTime || sort === 'shortest'}
          filedIn={group.kind}
          systemImg={systemImages[recipe.systemId] ?? null}
          {onSelect}
          {onAddToShoppingList}
          {onRemoveFromShoppingList}
          {onToggleFavourite}
        />
      {/snippet}
    </RecipeGroupList>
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

{#if arrangement}
  <RecipeArrangePanel
    open={arrangeOpen}
    anchorId={arrangeId}
    sorts={LIBRARY_SORTS}
    {sort}
    group={arrangement.group}
    systemCount={tagSystems.length}
    onSort={(value) => arrangement.setSort(value)}
    onGroup={(value) => arrangement.setGroup(value)}
    onClose={() => (arrangeOpen = false)}
  />
{/if}

<style>
  .crafting-browser-suggest {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-browser-suggest-label {
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fab-text-muted);
  }

  .crafting-browser-suggest-count {
    font-family: var(--fab-font-mono);
    font-size: 11px;
    font-weight: 500;
    color: var(--fab-text-muted);
  }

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

  .crafting-browser-searchbar {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-browser-searchbar > :global(.crafting-browser-search) {
    flex: 1 1 auto;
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
