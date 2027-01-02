<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(file-size): one page over every recipe scope, which owns its tags, its no-match state and its two panels; the tag and no-match rows themselves are in ActiveFilterTags and FilterNoMatch -->
<!--
  RecipeScopePage is a page over one set of recipes, such as the favourites: a title, a search,
  the All / Craftable / Almost tabs, a Filters panel and Sort, a count, and one scrolling
  list of recipe rows. It is prop-driven; the scope decides which recipes `held` carries and in
  what order, and the page narrows and sorts them for `view`.

  Props:
  | prop | contract |
  | --- | --- |
  | `title` | the scope's name, which heads the page and names its search |
  | `searchScope` | what the search is named for, when the title will not read in its place, such as "Search recipes" |
  | `held` | the scope's recipe summaries, in the scope's own order |
  | `view` | `{ search, ready, systemId, category, times, sort }`, read with `effectiveView` |
  | `sorts` | the sort ids offered, in order; `manual` keeps the scope's order |
  | `reorderable` | whether the scope's order is the player's to change: up and down buttons draw on a row while `manual` is the sort and nothing narrows the list |
  | `listedIds` | the ids of every recipe the library lists, or `null`; given, a row that leaves the scope while its recipe is still listed is kept in place |
  | `resetToken` | a value that changes when the view or the character does: the list starts over at the top |
  | `systems`, `categories` | the options the Filters panel offers, from the scope's own recipes |
  | `systemImages` | each crafting system's picture by id, drawn as the system's glyph on a row |
  | `newMark` | whether a row carries the New mark; a page of only newly learned recipes draws none |
  | `emptyTitle`, `emptyHint`, `emptyIcon` | what an empty scope says; the page's `children` snippet draws the way out beneath |

  Callbacks:
  - `onSearch`, `onReady`, `onSystem`, `onCategory`, `onTimes`, `onSort` — a view change; the page
    then starts over.
  - `onClear()` — Clear all or Clear everything; without it the page clears through the callbacks above.
  - `onMove(id, step)` — a row's up (`-1`) or down (`1`) button.
  - `onSelect`, `onAddToShoppingList`, `onRemoveFromShoppingList`, `onToggleFavourite` — a row's.

  A kept row reads "No longer in this list" until the view changes or a row is moved, so a
  mis-press can be pressed again and the list does not jump.
-->
<script>
  import { tick, untrack } from 'svelte';
  import { localize } from '../../util/foundryBridge.js';
  import {
    effectiveView,
    scopeCounts,
    scopeFilterCount,
    scopeFilters,
    scopeList,
    scopeSuggestions,
    withKeptRows,
  } from '../../../model/recipeScopeList.js';
  import { activeFilterTags, withoutFilter } from '../../../model/craftingLibraryFilters.js';
  import Button from '../../components/Button.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import Popover from '../../components/Popover.svelte';
  import RadioCardGroup from '../../components/RadioCardGroup.svelte';
  import SearchField from '../../components/SearchField.svelte';
  import SegmentedControl from '../../components/SegmentedControl.svelte';
  import ActiveFilterTags from './ActiveFilterTags.svelte';
  import CraftingFilters from './CraftingFilters.svelte';
  import FilterNoMatch from './FilterNoMatch.svelte';
  import RecipeListRow from './RecipeListRow.svelte';
  import { BATCH_STEP, clampRendered, nearEnd } from './recipeListWindow.js';

  let {
    title = '',
    searchScope = '',
    held = [],
    view,
    sorts = ['name', 'craftable', 'shortest'],
    reorderable = false,
    listedIds = null,
    resetToken = 0,
    systems = [],
    categories = [],
    selectedRecipeId = null,
    favouriteIds = [],
    favouritesLocked = false,
    shoppingIds = [],
    worldClock = null,
    systemImages = {},
    newMark = true,
    emptyIcon = 'fas fa-star',
    emptyTitle = '',
    emptyHint = '',
    onSelect = null,
    onSearch = null,
    onReady = null,
    onSystem = null,
    onCategory = null,
    onTimes = null,
    onSort = null,
    onClear = null,
    onMove = null,
    onAddToShoppingList = null,
    onRemoveFromShoppingList = null,
    onToggleFavourite = null,
    children = null,
  } = $props();

  const READY_LABELS = {
    all: 'FABRICATE.App.Crafting.Scope.Ready.All',
    craftable: 'FABRICATE.App.Crafting.Scope.Ready.Craftable',
    almost: 'FABRICATE.App.Crafting.Scope.Ready.Almost',
  };
  const SORT_LABELS = {
    manual: 'FABRICATE.App.Crafting.Scope.Sort.Manual',
    recent: 'FABRICATE.App.Crafting.Scope.Sort.Recent',
    name: 'FABRICATE.App.Crafting.Scope.Sort.Name',
    craftable: 'FABRICATE.App.Crafting.Scope.Sort.Craftable',
    shortest: 'FABRICATE.App.Crafting.Scope.Sort.Shortest',
  };

  const uid = $props.id();
  const filtersId = `${uid}-filters`;
  const sortId = `${uid}-sort`;
  let filtersOpen = $state(false);
  let sortOpen = $state(false);
  let list = $state(null);
  let root = $state(null);
  let rendered = $state(0);
  // Rows that left the scope, each with the place it held, for as long as the view stays as it was.
  let kept = $state.raw([]);
  // What a move did, for assistive technology: the focused button's name does not change.
  let moved = $state('');

  const shown = $derived(effectiveView(view, held));
  const listed = $derived(scopeList(held, shown));
  const counts = $derived(scopeCounts(held, shown));
  const narrowed = $derived(
    shown.search.trim() !== '' || shown.ready !== 'all' || scopeFilterCount(shown) > 0
  );
  // The ready tab is a control of its own, so only the filters the panel holds are tagged.
  const tags = $derived(activeFilterTags(scopeFilters(shown)).filter((tag) => tag.kind !== 'show'));
  const clearable = $derived(
    tags.length > 1 || shown.search.trim() !== '' || shown.ready !== 'all'
  );
  const showTime = $derived(shown.times.length > 0);
  const favouriteSet = $derived(new Set(favouriteIds));
  const shoppingSet = $derived(new Set(shoppingIds));
  const heldIds = $derived(new Set(held.map((item) => item.id)));
  const rows = $derived(withKeptRows(listed, kept, heldIds));
  const drawn = $derived(clampRendered(rendered, rows.length));
  const canMove = $derived(reorderable && shown.sort === 'manual' && !narrowed);
  const countText = $derived(
    listed.length < held.length
      ? localize('FABRICATE.App.Crafting.Browser.CountOf', {
          count: listed.length,
          total: held.length,
        })
      : listed.length === 1
        ? localize('FABRICATE.App.Crafting.Browser.CountOne')
        : localize('FABRICATE.App.Crafting.Browser.Count', { count: listed.length })
  );
  const filterCount = $derived(scopeFilterCount(shown));
  const readyOptions = $derived(
    Object.entries(READY_LABELS).map(([value, key]) => ({ value, label: localize(key) }))
  );
  const sortOptions = $derived(
    sorts.map((value) => ({ value, label: localize(SORT_LABELS[value]) }))
  );

  // A changed view is a fresh list: back to the first batch, at the top, with no kept rows. With
  // the view as it was, a row that leaves the scope is kept where it stood.
  let observedToken = untrack(() => resetToken);
  let observedRows = [];
  $effect.pre(() => {
    const token = resetToken;
    const live = heldIds;
    const listedNow = listedIds;
    untrack(() => {
      if (token !== observedToken) {
        observedToken = token;
        rendered = 0;
        kept = [];
        moved = '';
        if (list) list.scrollTop = 0;
      } else if (listedNow) {
        kept = observedRows
          .map((item, at) => ({ item, at }))
          .filter(({ item }) => !live.has(item.id) && listedNow.has(item.id));
      }
      observedRows = rows;
    });
  });

  function growIfNearEnd() {
    if (list && drawn < rows.length && nearEnd(list)) rendered = drawn + BATCH_STEP;
  }
  $effect(() => {
    void drawn;
    growIfNearEnd();
  });

  // A moved row is put back into the page, which drops focus, and its button may now be at the end
  // of its travel; focus then goes to the row's other button.
  async function moveRow(id, step) {
    kept = [];
    observedRows = listed;
    onMove?.(id, step);
    await tick();
    moved = localize('FABRICATE.App.Crafting.Scope.Moved', {
      name: listed[place(id)]?.name ?? '',
      position: place(id) + 1,
      total: listed.length,
    });
    const row = [...(list?.querySelectorAll('[data-recipe-id]') ?? [])].find(
      (node) => node.dataset.recipeId === id
    );
    const [pressed, other] = step < 0 ? ['up', 'down'] : ['down', 'up'];
    const usable = (way) => row?.querySelector(`.crafting-recipe-row-${way}:not(:disabled)`);
    (usable(pressed) ?? usable(other))?.focus();
  }

  // A removal goes through the page's own callbacks, so the host's state stays the one source.
  function removeFilter(tag) {
    const next = withoutFilter(scopeFilters(shown), tag);
    if (tag.kind === 'search') onSearch?.('');
    else if (tag.kind === 'ready' || tag.kind === 'show') onReady?.('all');
    else if (tag.kind === 'system') onSystem?.(null);
    else if (tag.kind === 'category') onCategory?.(null);
    else onTimes?.(next.times);
  }
  function clearAll() {
    if (onClear) onClear();
    else {
      onSearch?.('');
      onReady?.('all');
      onSystem?.(null);
      onCategory?.(null);
      onTimes?.([]);
    }
  }
  // A pressed suggestion row is gone once its narrowing is, so focus stays on the count that announces the result.
  async function removeSuggested(tag) {
    removeFilter(tag);
    await tick();
    root?.querySelector('[data-crafting-scope-count]')?.focus();
  }
  async function clearEverything() {
    clearAll();
    await tick();
    root?.querySelector('.crafting-browser-search input')?.focus();
  }

  const place = (id) => listed.findIndex((item) => item.id === id);
  const reorder = (id) =>
    canMove
      ? {
          canUp: place(id) > 0,
          canDown: place(id) < listed.length - 1,
          onUp: () => moveRow(id, -1),
          onDown: () => moveRow(id, 1),
        }
      : null;
</script>

<section class="crafting-scope" data-crafting-scope bind:this={root}>
  <header class="crafting-scope-header">
    <h2 class="crafting-scope-title">{title}</h2>
    <SearchField
      class="crafting-browser-search"
      value={shown.search}
      onChange={(value) => onSearch?.(value)}
      placeholder={localize('FABRICATE.App.Crafting.Scope.SearchPlaceholder', {
        scope: searchScope || title,
      })}
      ariaLabel={localize('FABRICATE.App.Crafting.Scope.SearchLabel', {
        scope: searchScope || title,
      })}
    >
      {#snippet countLabel()}
        <kbd class="crafting-scope-key" aria-hidden="true">/</kbd>
      {/snippet}
    </SearchField>
    <div class="crafting-scope-bar">
      <SegmentedControl
        options={readyOptions}
        value={shown.ready}
        ariaLabel={localize('FABRICATE.App.Crafting.Scope.Ready.Label')}
        optionDataAttr="data-crafting-scope-ready"
        onChange={(value) => onReady?.(value)}
      />
      <span class="crafting-scope-tools">
        <Button
          id={filtersId}
          icon="fas fa-sliders"
          data-crafting-scope-filters=""
          aria-haspopup="dialog"
          aria-expanded={filtersOpen}
          onclick={() => (filtersOpen = !filtersOpen)}
        >
          {filterCount > 0
            ? localize('FABRICATE.App.Crafting.Scope.FiltersCount', { count: filterCount })
            : localize('FABRICATE.App.Crafting.Scope.Filters')}
        </Button>
        <IconButton
          id={sortId}
          icon="fas fa-arrow-down-wide-short"
          ariaLabel={localize('FABRICATE.App.Crafting.Scope.Sort.Label')}
          data-crafting-scope-sort=""
          aria-haspopup="dialog"
          aria-expanded={sortOpen}
          onclick={() => (sortOpen = !sortOpen)}
        />
      </span>
    </div>
    <ActiveFilterTags
      {tags}
      {systems}
      {categories}
      {clearable}
      onRemove={removeFilter}
      onClearAll={clearEverything}
    />
    <p
      class="crafting-scope-count"
      aria-live="polite"
      aria-atomic="true"
      data-crafting-scope-count
      tabindex="-1"
      data-keyboard-focus="true"
      data-chip-remove-fallback
    >
      {countText}
    </p>
  </header>
  <p class="visually-hidden" aria-live="polite" aria-atomic="true" data-crafting-scope-moved>
    {moved}
  </p>

  {#if rows.length > 0}
    <div
      class={['crafting-scope-list', { 'is-columns': !canMove }]}
      role="list"
      data-crafting-scope-list
      bind:this={list}
      onscroll={growIfNearEnd}
    >
      {#each rows.slice(0, drawn) as recipe (recipe.id)}
        <RecipeListRow
          {recipe}
          selected={recipe.id === selectedRecipeId}
          favourite={favouriteSet.has(recipe.id)}
          favouriteLocked={favouritesLocked}
          inShoppingList={shoppingSet.has(recipe.id)}
          gone={!heldIds.has(recipe.id)}
          reorder={heldIds.has(recipe.id) ? reorder(recipe.id) : null}
          {worldClock}
          {showTime}
          {newMark}
          systemImg={systemImages[recipe.systemId] ?? null}
          {onSelect}
          {onAddToShoppingList}
          {onRemoveFromShoppingList}
          {onToggleFavourite}
        />
      {/each}
    </div>
  {:else if narrowed}
    <div class="crafting-scope-none" data-crafting-scope-none>
      <FilterNoMatch
        suggestions={scopeSuggestions(held, shown)}
        query={shown.search}
        onRemove={removeSuggested}
        onClearEverything={clearEverything}
      />
    </div>
  {:else}
    <div class="crafting-scope-empty" data-crafting-scope-empty>
      <EmptyState icon={emptyIcon} title={emptyTitle} hint={emptyHint}>
        {#if children}{@render children()}{/if}
      </EmptyState>
    </div>
  {/if}
</section>

<Popover
  open={filtersOpen}
  anchorId={filtersId}
  placement="bottom-end"
  ariaLabel={localize('FABRICATE.App.Crafting.Scope.FiltersTitle')}
  onClose={() => (filtersOpen = false)}
>
  {#snippet body()}
    <div class="crafting-scope-panel" data-crafting-scope-panel>
      <CraftingFilters
        heading={localize('FABRICATE.App.Crafting.Scope.FiltersTitle')}
        withShow={false}
        systemFilter={shown.systemId}
        {systems}
        categoryFilter={shown.category}
        {categories}
        timeBands={shown.times}
        {counts}
        onSystemChange={(id) => onSystem?.(id)}
        onCategoryChange={(category) => onCategory?.(category)}
        onTimeChange={(bands) => onTimes?.(bands)}
      />
      <div class="crafting-scope-panel-foot">
        <span class="crafting-scope-count">{countText}</span>
        <Button data-crafting-scope-done="" onclick={() => (filtersOpen = false)}>
          {localize('FABRICATE.App.Crafting.Scope.Done')}
        </Button>
      </div>
    </div>
  {/snippet}
</Popover>

<Popover
  open={sortOpen}
  anchorId={sortId}
  placement="bottom-end"
  ariaLabel={localize('FABRICATE.App.Crafting.Scope.Sort.Label')}
  onClose={() => (sortOpen = false)}
>
  {#snippet body()}
    <div class="crafting-scope-panel" data-crafting-scope-sorts>
      <RadioCardGroup
        legend={localize('FABRICATE.App.Crafting.Scope.Sort.Legend')}
        legendVisible
        groupName={`${uid}-sort`}
        columns={1}
        options={sortOptions}
        value={shown.sort}
        onChange={(value) => onSort?.(value)}
      />
    </div>
  {/snippet}
</Popover>

<style>
  /* The size container for the list's columns, so they follow the page's width and not the
     window's: an open details pane narrows the page and the list falls back to one column. */
  .crafting-scope {
    container-type: inline-size;
    container-name: crafting-library;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    height: 100%;
    min-height: 0;
  }

  .crafting-scope-header {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .crafting-scope-title {
    margin: 0;
    border: 0;
    font-family: var(--fab-font-serif);
    font-size: 18px;
    font-weight: 600;
  }

  .crafting-scope-header > :global(.crafting-browser-search) {
    flex: none;
    min-width: 0;
  }

  .crafting-scope-key {
    padding: 0 var(--fab-space-chip);
    border: 1px solid var(--fab-border);
    border-radius: 6px;
    font: inherit;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .crafting-scope-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .crafting-scope-tools {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-scope-count {
    margin: 0;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .crafting-scope-list {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: var(--fab-space-2);
    overflow-y: auto;
    padding-right: var(--fab-space-2xs);
  }

  /* A list the player does not order runs in two columns where the page is wide enough, as the
     library does; one the player orders keeps one, so its up and down buttons read in sequence. */
  @container crafting-library (min-width: 720px) {
    .crafting-scope-list.is-columns {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  /* The prototype's no-state card is a centred card, not a page-wide band. */
  .crafting-scope-none {
    width: 100%;
    max-width: 460px;
    margin-inline: auto;
  }

  /* The prototype's no-state card is a centred card, not a page-wide band. */
  .crafting-scope-empty {
    width: 100%;
    max-width: 440px;
    margin-inline: auto;
  }

  .crafting-scope-panel {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    width: 320px;
    max-width: 100%;
  }

  .crafting-scope-panel-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }
</style>
