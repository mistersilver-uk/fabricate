<!-- Svelte 5 runes mode -->
<!--
  Recipe access list (Books & Scrolls `restricted` visibility mode). A search +
  Category filter + Access filter over the system's recipes; each row shows the
  recipe icon, name, category pill, and a grant chip — "N char · N player" when
  granted, or a danger "No access" chip when no character or player is granted.
  Selecting a row surfaces the GrantAccessInspector for that recipe. Modelled on
  RecipesBrowserView but simpler (no enable / duplicate / delete actions).

  Props:
   - recipes: projected recipe rows ({ id, name, img, category, accessSummary }).
   - recipeCategories: [{ name, count }] for the Category filter.
   - recipeSearchTerm: current search term (owned by the parent).
   - selectedRecipeId: id of the highlighted recipe.
   - onSearchChange(term): search input handler.
   - onSelectRecipe(id): row-select handler.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import Button from '../../components/Button.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import Pagination from '../../components/Pagination.svelte';
  import { resolveRecipeImage } from '../../util/craftingImageDefaults.js';
  import { getRecipeCategoryLabel } from '../../../../utils/recipeCategories.js';
  import { categoryInFilter, recipeCategoryFilterList } from './categoryViewOptions.js';
  import SearchField from '../../components/SearchField.svelte';
  import FilterBar from '../../components/FilterBar.svelte';
  import Select from '../../components/Select.svelte';
  import Well from '../../components/Well.svelte';

  let {
    recipes = [],
    recipeCategories = [],
    recipeCategoryView = null,
    recipeSearchTerm = '',
    selectedRecipeId = '',
    onSearchChange = () => {},
    onSelectRecipe = () => {},
  } = $props();

  let categoryFilter = $state('all');
  let accessFilter = $state('all');
  let pageIndex = $state(0);
  let pageSize = $state(10);

  function grantCount(recipe) {
    const summary = recipe?.accessSummary || {};
    return (summary.characterCount || 0) + (summary.playerCount || 0);
  }

  const filteredRecipes = $derived(
    (recipes || []).filter((recipe) => {
      const matchesCategory =
        categoryFilter === 'all' ||
        categoryInFilter(recipeCategoryView, categoryFilter, recipe.category);
      const granted = grantCount(recipe) > 0;
      const matchesAccess =
        accessFilter === 'all' ||
        (accessFilter === 'granted' && granted) ||
        (accessFilter === 'none' && !granted);
      return matchesCategory && matchesAccess;
    })
  );
  const filtersActive = $derived(
    (recipeSearchTerm || '').trim().length > 0 || categoryFilter !== 'all' || accessFilter !== 'all'
  );
  const paginatedRecipes = $derived(
    filteredRecipes.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)
  );

  $effect(() => {
    if (pageIndex > 0 && pageIndex * pageSize >= filteredRecipes.length) {
      pageIndex = 0;
    }
  });

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  function categoryLabel(recipe) {
    return getRecipeCategoryLabel(recipe?.category, localize);
  }

  function grantChipLabel(recipe) {
    const summary = recipe?.accessSummary || {};
    return text('FABRICATE.Admin.Manager.Access.GrantChip', '{chars} char · {players} player')
      .replace('{chars}', summary.characterCount || 0)
      .replace('{players}', summary.playerCount || 0);
  }

  function isSelectedRecipe(recipe) {
    return !!selectedRecipeId && recipe.id === selectedRecipeId;
  }

  function clearFilters() {
    categoryFilter = 'all';
    accessFilter = 'all';
    onSearchChange('');
  }

  // Both vocabularies carry their `<option>` text verbatim, the category rows included: the
  // `name (count)` join is the form a GM reads in the control.
  const categorySelectOptions = $derived(
    recipeCategoryFilterList(recipeCategoryView, recipeCategories || [], text, (name) => name)
  );

  const accessSelectOptions = $derived([
    { value: 'all', label: text('FABRICATE.Admin.Manager.Access.FilterAll', 'All recipes') },
    {
      value: 'granted',
      label: text('FABRICATE.Admin.Manager.Access.FilterGranted', 'Granted'),
    },
    { value: 'none', label: text('FABRICATE.Admin.Manager.Access.FilterNone', 'No access') },
  ]);
</script>

<main
  class="manager-main"
  aria-label={text('FABRICATE.Admin.Manager.Access.Title', 'Recipe access')}
>
  <FilterBar ariaLabel={text('FABRICATE.Admin.Manager.Access.Filters', 'Access filters')}>
    <SearchField
      value={recipeSearchTerm || ''}
      onChange={(next) => onSearchChange(next)}
      placeholder={text('FABRICATE.Admin.Manager.Recipe.SearchPlaceholder', 'Search recipes...')}
      ariaLabel={text('FABRICATE.Admin.Manager.Recipe.SearchLabel', 'Search recipes')}
      inputProps={{ 'data-access-search': '' }}
    />
    <!-- Both wrappers are a `<span>` rather than the `<label>` they were: `Select.svelte`'s host
         invariant, and each trigger keeps the `aria-label` its select carried. -->
    <span class="manager-filter">
      <span>{text('FABRICATE.Admin.Manager.Recipe.Category', 'Category')}</span>
      <Select
        size="form"
        value={categoryFilter}
        options={categorySelectOptions}
        showTick={false}
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Recipe.CategoryFilterLabel',
          'Filter recipes by category'
        )}
        triggerProps={{ 'data-access-category-filter': '' }}
        onChange={(next) => (categoryFilter = next)}
      />
    </span>
    <span class="manager-filter">
      <span>{text('FABRICATE.Admin.Manager.Access.Filter', 'Access')}</span>
      <Select
        size="form"
        value={accessFilter}
        options={accessSelectOptions}
        showTick={false}
        ariaLabel={text('FABRICATE.Admin.Manager.Access.FilterLabel', 'Filter recipes by access')}
        triggerProps={{ 'data-access-filter': '' }}
        onChange={(next) => (accessFilter = next)}
      />
    </span>
    <Chip
      >{text('FABRICATE.Admin.Manager.SearchCount', '{shown} of {total}')
        .replace('{shown}', filteredRecipes.length)
        .replace('{total}', (recipes || []).length)}</Chip
    >
    {#if filtersActive}
      <Button class="manager-clear-filters" data-clear-filters="access" onclick={clearFilters}>
        <i class="fas fa-times" aria-hidden="true"></i>
        <span>{text('FABRICATE.Admin.Manager.ClearFilters', 'Clear filters')}</span>
      </Button>
    {/if}
  </FilterBar>

  <section
    class="manager-table-scroll manager-access-scroll"
    aria-label={text('FABRICATE.Admin.Manager.Access.Table', 'Recipe access table')}
  >
    {#if (recipes || []).length === 0}
      <EmptyState
        icon="fas fa-user-lock"
        title={text('FABRICATE.Admin.Manager.Recipe.EmptyTitle', 'No recipes yet')}
        hint={text(
          'FABRICATE.Admin.Manager.Recipe.EmptyHint',
          'Create recipes for the selected crafting system.'
        )}
      />
    {:else if filteredRecipes.length === 0}
      <EmptyState
        icon="fas fa-search"
        title={text(
          'FABRICATE.Admin.Manager.Recipe.EmptySearchTitle',
          'No recipes match these filters'
        )}
        hint={text(
          'FABRICATE.Admin.Manager.Access.EmptySearchHint',
          'Clear search and filters to show every recipe in this system.'
        )}
      >
        <Button onclick={clearFilters}
          >{text('FABRICATE.Admin.Manager.ClearSearch', 'Clear search')}</Button
        >
      </EmptyState>
    {:else}
      <!--
        A real `<ul>`/`<li>`, not a `<button role="listitem">`: `listitem` on a button
        overrode the button's own interactive role, which the compiler reports and which
        told assistive technology the row was not operable. `role="list"` is deliberately
        NOT restated on the `<ul>`: it is the element's implicit role, so it says nothing
        the markup does not already say. (Note the compiler does NOT report that one —
        `a11y_no_redundant_roles` fires for `<nav role="navigation">` and
        `<button role="button">`, but Svelte 5.56 exempts `<ul role="list">`, because the
        redundancy is a documented Safari/VoiceOver workaround. It is dropped on the merits,
        not to placate a gate.)

        `aria-current`, not `aria-pressed`. This is single-select master-detail: a row
        cannot be un-pressed, and selecting another silently un-presses the first, so
        "pressed" describes a toggle the user has no way to reverse. `aria-selected` is
        valid only on `option`/`tab`/`row`/`treeitem`, so it would trade one
        `a11y_role_supports_aria_props` warning for another. `aria-current` is global,
        means exactly "the current item in a set of related items", and needs no roving
        tabindex. It is emitted only when true — an ABSENT attribute, never
        `aria-current="false"`.
      -->
      <ul class="manager-access-list">
        {#each paginatedRecipes as recipe (recipe.id)}
          {@const granted = grantCount(recipe) > 0}
          <li class="manager-access-row-item">
            <Well
              flush
              tone={isSelectedRecipe(recipe) ? 'accent' : ''}
              class="manager-access-row-well"
            >
              <button
                type="button"
                class={`manager-access-row ${isSelectedRecipe(recipe) ? 'is-selected' : ''}`}
                aria-current={isSelectedRecipe(recipe) ? 'true' : undefined}
                data-access-row={recipe.id}
                onclick={() => onSelectRecipe(recipe.id)}
              >
                <!-- The shared tile, at the art ladder's 38. Its `art` is the ONE shared recipe-image
                     chokepoint, so a row still shows the recipe's own artwork and never a
                     containing book's. -->
                <Medallion art={resolveRecipeImage(recipe)} alt="" icon="fas fa-scroll" size={38} />
                <span class="manager-access-copy">
                  <span class="manager-access-heading">
                    <span class="manager-access-name" title={recipe.name}>{recipe.name}</span>
                    <Chip class="manager-access-category">{categoryLabel(recipe)}</Chip>
                  </span>
                  {#if granted}
                    <Chip
                      tone="active"
                      icon="fas fa-users"
                      class="manager-access-grant-chip"
                      data-access-grant={recipe.id}
                    >
                      <span>{grantChipLabel(recipe)}</span>
                    </Chip>
                  {:else}
                    <Chip
                      tone="danger"
                      icon="fas fa-lock"
                      class="manager-access-grant-chip"
                      data-access-grant={recipe.id}
                    >
                      <span>{text('FABRICATE.Admin.Manager.Access.NoAccess', 'No access')}</span>
                    </Chip>
                  {/if}
                </span>
                <i class="fas fa-chevron-right manager-access-chevron" aria-hidden="true"></i>
              </button>
            </Well>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <Pagination
    totalCount={filteredRecipes.length}
    {pageSize}
    {pageIndex}
    onPageChange={(next) => (pageIndex = next)}
    onPageSizeChange={(next) => {
      pageSize = next;
      pageIndex = 0;
    }}
  />
</main>

<style>
  /* The list reset is load-bearing, not tidiness. Foundry's `@layer elements.typography`
     carries `ul, ol { margin: 1rem 0; padding: 0 0 0 1.5em }`, so an unreset `<ul>` here
     draws bullets and a ~21-24px indent on a GM screen. A scoped block is enough:
     `css: 'injected'` emits these rules unlayered and Fabricate declares no `@layer`
     anywhere, so an unlayered rule beats Foundry's layered one whatever the specificity. */
  .manager-access-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  /* The `<li>` is a pure wrapper; the button inside it is the full-width row, and without
     this the 100%-width button has no block to fill. */
  .manager-access-row-item {
    display: flex;
  }

  .manager-access-row-item > :global(.manager-access-row-well) {
    flex: 1;
    min-width: 0;
  }

  /* The `Well` draws the box and its accent tone marks the selected row; the button inside it is
     the full-width control and draws none of its own. */
  .manager-access-row {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
    width: 100%;
    padding: var(--fab-space-2) var(--fab-space-3);
    border: 0;
    border-radius: inherit;
    background: none;
    text-align: left;
    cursor: pointer;
  }

  .manager-access-copy {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2xs);
    flex: 1;
    min-width: 0;
  }

  .manager-access-heading {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-access-name {
    font-weight: 600;
    color: var(--fab-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Both are `Chip`s, so this component's scoping hash is not on them.
     Reach them through `:global`, nested under a selector that DOES carry the hash. */
  .manager-access-heading :global(.manager-access-category) {
    flex: 0 0 auto;
  }

  .manager-access-copy :global(.manager-access-grant-chip) {
    align-self: flex-start;
  }

  .manager-access-chevron {
    flex: 0 0 auto;
    color: var(--fab-text-subtle);
    font-size: 0.72rem;
  }
</style>
