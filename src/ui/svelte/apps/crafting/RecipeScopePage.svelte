<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(file-size): one page over every recipe scope, which owns its tags, its no-match state and its two panels, and takes a scope's own tags, groups and row notes; the tag and no-match rows themselves are in ActiveFilterTags and FilterNoMatch -->
<!--
  RecipeScopePage is a page over one set of recipes, such as the favourites: a title, a search,
  the All / Craftable / Almost tabs, a Filters panel and a Sort and group panel, a count, and one
  `RecipeGroupList` of recipe rows. It is prop-driven; the scope decides which recipes `held` carries and in
  what order, and the page narrows and sorts them for `view`.

  Props:
  | prop | contract |
  | --- | --- |
  | `title` | the scope's name, which heads the page and names its search |
  | `searchScope` | what the search is named for, when the title will not read in its place, such as "Search recipes" |
  | `held` | the scope's recipe summaries, in the scope's own order |
  | `view` | `{ search, ready, systemId, categories, times, sort, group }`, read with `effectiveView` |
  | `folds` | the keys of the folded groups, apart from `view` so a fold redraws without re-sorting |
  | `sorts` | the sort ids offered, in order; `manual` keeps the scope's order |
  | `reorderable` | whether the scope's order is the player's to change: up and down buttons draw on a row while `manual` is the sort and nothing narrows or groups the list |
  | `listedIds` | the ids of every recipe the library lists, or `null`; given, a row that leaves the scope while its recipe is still listed is kept in place |
  | `resetToken` | a value that changes when the view or the character does: the list starts over at the top |
  | `systems`, `categories` | the systems the Filters panel offers and the category options that head groups, from the scope's own recipes |
  | `categoryShape` | the library's category tree, whose rows the Filters panel draws with counts over `held`; built from `held` when not given |
  | `systemImages` | each crafting system's picture by id, drawn as the system's glyph on a row |
  | `newMark` | whether a row carries the New mark; a page of only newly learned recipes draws none |
  | `emptyTitle`, `emptyHint`, `emptyIcon` | what an empty scope says; the page's `children` snippet draws the way out beneath |
  | `header` | a snippet drawn in place of the title, for a scope that heads itself, such as a collection |
  | `saver`, `saveAll` | `SaveToCollection`'s, or null, and whether the count line offers "Save all N" for the recipes listed while a search, a filter or a scope's own tag narrows them |
  | `removeLabel` | given with `onRemove`, `(recipe) => string`: the name of that row's button that takes it out of the scope, from the row's own name, which a redacted teaser's summary already holds in place of the real one |
  | `total` | the count a narrowed list is read against, `held`'s length by default |
  | `scopeTags` | `{ tags, onRemove(tag), onClear() }`, tags of the scope's own, each with its `label`, drawn before the filters' and cleared with them |
  | `autoGroups`, `rowNote` | `(rows) => groups` in place of the Automatic grouping, and `(recipe) => text` drawn on each row, or `null` |

  Callbacks:
  - `onSearch`, `onReady`, `onSystem`, `onCategories`, `onTimes`, `onSort`, `onGroup` — a view
    change; the page then starts over. `onFold(key, folded)` folds a group in place.
  - `onClear()` — Clear all or Clear everything; without it the page clears through the callbacks above.
  - `onMove(id, step)` — a row's up (`-1`) or down (`1`) button.
  - `onRemove(id)` — a row's remove button, drawn only on a row the scope holds. The row then reads
    as kept and its button goes, so focus moves to the next row's remove button, else the previous
    row's, else the page's `[data-crafting-scope-remove-fallback]` control.
  - `onSelect`, `onAddToShoppingList`, `onRemoveFromShoppingList`, `onToggleFavourite` — a row's.

  A kept row reads "No longer in this list" until the view changes or a row is moved, so a
  mis-press can be pressed again and the list does not jump.
-->
<script>
  import { tick, untrack } from 'svelte';
  import { localize } from '../../util/foundryBridge.js';
  import {
    effectiveView,
    scopeCategoryCounts,
    scopeCounts,
    scopeFilterCount,
    scopeFilters,
    scopeList,
    scopeSuggestions,
    withKeptRows,
  } from '../../../model/recipeScopeList.js';
  import { activeFilterTags, withoutFilter } from '../../../model/craftingLibraryFilters.js';
  import { groupRecipes } from '../../../model/craftingLibraryOrder.js';
  import { categoryTreeShape } from '../../../model/playerCategoryTree.js';
  import Button from '../../components/Button.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import Popover from '../../components/Popover.svelte';
  import SearchField from '../../components/SearchField.svelte';
  import SegmentedControl from '../../components/SegmentedControl.svelte';
  import ActiveFilterTags from './ActiveFilterTags.svelte';
  import CraftingFilters from './CraftingFilters.svelte';
  import FilterNoMatch from './FilterNoMatch.svelte';
  import RecipeArrangePanel from './RecipeArrangePanel.svelte';
  import RecipeGroupList from './RecipeGroupList.svelte';
  import RecipeListRow from './RecipeListRow.svelte';
  import RecipeCountTools from './RecipeCountTools.svelte';
  import { savableIds } from '../../../model/recipeCollectionView.js';

  let {
    title = '',
    searchScope = '',
    held = [],
    view,
    folds = [],
    sorts = ['name', 'craftable', 'favourites', 'shortest'],
    reorderable = false,
    listedIds = null,
    resetToken = 0,
    systems = [],
    categories = [],
    categoryShape = null,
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
    onCategories = null,
    onTimes = null,
    onSort = null,
    onGroup = null,
    onFold = null,
    onClear = null,
    onMove = null,
    onAddToShoppingList = null,
    onRemoveFromShoppingList = null,
    onToggleFavourite = null,
    onRemove = null,
    removeLabel = () => '',
    saver = null,
    saveAll = false,
    header = null,
    total = null,
    scopeTags = null,
    autoGroups = null,
    rowNote = null,
    children = null,
  } = $props();

  const READY_LABELS = {
    all: 'FABRICATE.App.Crafting.Scope.Ready.All',
    craftable: 'FABRICATE.App.Crafting.Scope.Ready.Craftable',
    almost: 'FABRICATE.App.Crafting.Scope.Ready.Almost',
  };

  const uid = $props.id();
  const filtersId = `${uid}-filters`;
  const sortId = `${uid}-sort`;
  let filtersOpen = $state(false);
  let sortOpen = $state(false);
  let list = $state(null);
  let root = $state(null);
  // Rows that left the scope, each with the place it held, for as long as the view stays as it was.
  let kept = $state.raw([]);
  // What a move did, for assistive technology: the focused button's name does not change.
  let moved = $state('');

  // The library's rows, so a category the scope holds none of still draws, for the systems it holds.
  const heldSystems = $derived(new Set(held.map((summary) => summary.systemId)));
  const treeShape = $derived.by(() => {
    const shape = categoryShape ?? categoryTreeShape(held);
    const sections = shape.sections.filter((section) => heldSystems.has(section.systemId));
    if (sections.length === shape.sections.length) return shape;
    // A tick for a system the scope no longer holds is not drawn, so it reads as none too.
    const nodes = new Map([...shape.nodes].filter(([, node]) => heldSystems.has(node.systemId)));
    return { sections, nodes };
  });
  const shown = $derived(effectiveView(view, held, treeShape));
  const listed = $derived(scopeList(held, shown, favouriteIds));
  const counts = $derived(scopeCounts(held, shown));
  const categoryTree = $derived({
    shape: treeShape,
    counts: scopeCategoryCounts(held, shown),
    ticked: shown.categories,
    readinessCounted: shown.ready === 'all',
    systemImages,
  });
  const narrowed = $derived(
    shown.search.trim() !== '' || shown.ready !== 'all' || scopeFilterCount(shown) > 0
  );
  // The ready tab is a control of its own, so only the filters the panel holds are tagged.
  const tags = $derived([
    ...(scopeTags?.tags ?? []),
    ...activeFilterTags(scopeFilters(shown)).filter((tag) => tag.kind !== 'show'),
  ]);
  const clearable = $derived(
    tags.length > 1 || shown.search.trim() !== '' || shown.ready !== 'all'
  );
  const showTime = $derived(shown.times.length > 0 || shown.sort === 'shortest');
  const favouriteSet = $derived(new Set(favouriteIds));
  const shoppingSet = $derived(new Set(shoppingIds));
  const heldIds = $derived(new Set(held.map((item) => item.id)));
  const rows = $derived(withKeptRows(listed, kept, heldIds));
  const groups = $derived(
    autoGroups && (shown.group ?? 'auto') === 'auto'
      ? autoGroups(rows)
      : groupRecipes(rows, shown.group, { systems, categories })
  );
  const grouped = $derived(groups[0]?.kind !== 'all');
  const canMove = $derived(reorderable && shown.sort === 'manual' && !narrowed && !grouped);
  const countText = $derived(
    listed.length < (total ?? held.length)
      ? localize('FABRICATE.App.Crafting.Browser.CountOf', {
          count: listed.length,
          total: total ?? held.length,
        })
      : listed.length === 1
        ? localize('FABRICATE.App.Crafting.Browser.CountOne')
        : localize('FABRICATE.App.Crafting.Browser.Count', { count: listed.length })
  );
  const filterCount = $derived(scopeFilterCount(shown));
  // Only the recipes listed as matching: a row kept after it stopped matching is not saved.
  const saveIds = $derived(
    saveAll && (narrowed || (scopeTags?.tags?.length ?? 0) > 0) ? savableIds(listed) : []
  );
  const readyOptions = $derived(
    Object.entries(READY_LABELS).map(([value, key]) => ({ value, label: localize(key) }))
  );

  // A changed view is a fresh list, which the list starts over, with no kept rows. With the view
  // as it was, a row that leaves the scope is kept where it stood.
  let observedToken = untrack(() => resetToken);
  let observedRows = [];
  $effect.pre(() => {
    const token = resetToken;
    const live = heldIds;
    const listedNow = listedIds;
    untrack(() => {
      if (token !== observedToken) {
        observedToken = token;
        kept = [];
        moved = '';
      } else if (listedNow) {
        kept = observedRows
          .map((item, at) => ({ item, at }))
          .filter(({ item }) => !live.has(item.id) && listedNow.has(item.id));
      }
      observedRows = rows;
    });
  });

  // Down from the search enters the list, and Up from its top returns here.
  function onKeydown(event) {
    if (event.defaultPrevented || event.isComposing || event.key !== 'ArrowDown') return;
    if (event.altKey || event.ctrlKey || event.metaKey || rows.length === 0) return;
    if (!event.target?.closest?.('.crafting-browser-search')) return;
    event.preventDefault();
    void list?.focusEntry(0);
  }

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
    const row = [...(root?.querySelectorAll('[data-recipe-id]') ?? [])].find(
      (node) => node.dataset.recipeId === id
    );
    const [pressed, other] = step < 0 ? ['up', 'down'] : ['down', 'up'];
    const usable = (way) => row?.querySelector(`.crafting-recipe-row-${way}:not(:disabled)`);
    (usable(pressed) ?? usable(other))?.focus();
  }

  // A removed row stays as a kept row with no remove button, so focus goes to the nearest row that
  // still has one, the next before the previous, and else to the page's fallback control.
  async function removeRow(id) {
    const order = [...(root?.querySelectorAll('[data-recipe-id]') ?? [])];
    const at = order.findIndex((node) => node.dataset.recipeId === id);
    const after = order.slice(at + 1).map((node) => node.dataset.recipeId);
    const before = order
      .slice(0, Math.max(at, 0))
      .map((node) => node.dataset.recipeId)
      .reverse();
    onRemove?.(id);
    await tick();
    const button = (rowId) =>
      [...(root?.querySelectorAll('[data-recipe-id]') ?? [])]
        .find((node) => node.dataset.recipeId === rowId)
        ?.querySelector('.crafting-recipe-row-remove');
    const next = [...after, ...before].map(button).find(Boolean);
    (next ?? root?.querySelector('[data-crafting-scope-remove-fallback]'))?.focus();
  }

  // A removal goes through the page's own callbacks, so the host's state stays the one source.
  function removeFilter(tag) {
    const next = withoutFilter(scopeFilters(shown), tag);
    if (tag.kind === 'term') scopeTags?.onRemove?.(tag);
    else if (tag.kind === 'search') onSearch?.('');
    else if (tag.kind === 'ready' || tag.kind === 'show') onReady?.('all');
    else if (tag.kind === 'system') {
      onSystem?.(null);
      onCategories?.([]);
    } else if (tag.kind === 'category') onCategories?.(next.categories);
    else onTimes?.(next.times);
  }
  function clearAll() {
    scopeTags?.onClear?.();
    if (onClear) onClear();
    else {
      onSearch?.('');
      onReady?.('all');
      onSystem?.(null);
      onCategories?.([]);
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

<!-- svelte-ignore a11y_no_static_element_interactions -->
<section class="crafting-scope" data-crafting-scope bind:this={root} onkeydown={onKeydown}>
  <header class="crafting-scope-header">
    {#if header}{@render header()}{:else}<h2 class="crafting-scope-title">{title}</h2>{/if}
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
          ariaLabel={localize('FABRICATE.App.Crafting.Scope.Arrange')}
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
      categoryShape={treeShape}
      {clearable}
      onRemove={removeFilter}
      onClearAll={clearEverything}
    />
    <div class="crafting-scope-countline">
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
      <RecipeCountTools {saver} {saveIds} />
    </div>
  </header>
  <p class="visually-hidden" aria-live="polite" aria-atomic="true" data-crafting-scope-moved>
    {moved}
  </p>

  {#if rows.length > 0}
    <RecipeGroupList
      bind:this={list}
      class="crafting-scope-list"
      {groups}
      {folds}
      craftableCounts={shown.ready === 'all'}
      columns={!canMove}
      {resetToken}
      onFold={(key, folded) => onFold?.(key, folded)}
      onExitTop={() => root?.querySelector('.crafting-browser-search input')?.focus()}
      data-crafting-scope-list
    >
      {#snippet row(recipe, group)}
        <RecipeListRow
          {recipe}
          selected={recipe.id === selectedRecipeId}
          favourite={favouriteSet.has(recipe.id)}
          favouriteLocked={favouritesLocked}
          inShoppingList={shoppingSet.has(recipe.id)}
          gone={!heldIds.has(recipe.id)}
          reorder={heldIds.has(recipe.id) ? reorder(recipe.id) : null}
          remove={onRemove && heldIds.has(recipe.id)
            ? { label: removeLabel(recipe), onRemove: removeRow }
            : null}
          {worldClock}
          {showTime}
          {newMark}
          filedIn={group.kind}
          note={rowNote?.(recipe) ?? ''}
          systemImg={systemImages[recipe.systemId] ?? null}
          {onSelect}
          {onAddToShoppingList}
          {onRemoveFromShoppingList}
          {onToggleFavourite}
        />
      {/snippet}
    </RecipeGroupList>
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
        {categoryTree}
        timeBands={shown.times}
        {counts}
        onSystemChange={(id) => onSystem?.(id)}
        onCategoriesChange={(ids) => onCategories?.(ids)}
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

<RecipeArrangePanel
  open={sortOpen}
  anchorId={sortId}
  {sorts}
  sort={shown.sort}
  group={shown.group ?? 'auto'}
  systemCount={systems.length}
  {onSort}
  {onGroup}
  onClose={() => (sortOpen = false)}
/>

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

  .crafting-scope-countline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
    min-height: 28px;
  }

  .crafting-scope-count {
    margin: 0;
    font-size: 11px;
    color: var(--fab-text-muted);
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
