<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): wires the crafting store's scope view, favourites and shopping list into the one RecipeScopePage its three pages share; it draws nothing of its own, so it is a composition of an app-level page rather than a primitive another screen could use -->
<!--
  ScopeScreen is one scope page of the Crafting tab, such as the favourites or the search results:
  `RecipeScopePage` over the recipes a scope holds, wired to the crafting store's scope view, its
  favourites and its shopping list. A page that starts over, or a change of character, starts the
  list over at the top.

  Props:
  | prop | contract |
  | --- | --- |
  | `store` | the crafting store, for the scope view, the favourites and the shopping list |
  | `title`, `searchScope` | the scope's name, which heads the page and names its search, and what the search is named for when the title will not read there |
  | `held` | the scope's summaries, in the order the scope keeps |
  | `summaries` | every recipe the library lists, so a row that leaves the scope is kept in place |
  | `sorts` | the sort ids offered |
  | `reorderable`, `onMove(id, step)` | whether the player orders the scope, and a row's up or down button |
  | `emptyTitle`, `emptyHint`, `emptyIcon` | what an empty scope says; the page's `children` draw the way out beneath |
  | `selectedRecipeId`, `worldClock`, `systemImages` | the open recipe, the clock the New mark reads, and each system's picture |
  | `newMark` | whether a row carries the New mark |
  | `page` | more of `RecipeScopePage`'s props, such as a scope's own tags and groups |

  Callbacks: `onSelect(id)`, `onAddToShoppingList(id)`, `onRemoveFromShoppingList(id)` and
  `onToggleFavourite(id)`, each a row's; the last is the caller's, which announces it.
  Any other prop, such as `header` or `onRemove`, is passed on to `RecipeScopePage`.
-->
<script>
  import { listedSystems } from '../../../model/craftingLibraryFilters.js';
  import { playerCategoryOptions } from '../../../model/playerCategoryFilter.js';
  import RecipeScopePage from './RecipeScopePage.svelte';

  let {
    store,
    title = '',
    searchScope = '',
    held = [],
    summaries = [],
    sorts = ['name', 'craftable', 'favourites', 'shortest'],
    reorderable = false,
    emptyTitle = '',
    emptyHint = '',
    emptyIcon = undefined,
    selectedRecipeId = null,
    worldClock = null,
    systemImages = {},
    newMark = true,
    onSelect = null,
    onMove = null,
    onAddToShoppingList = null,
    onRemoveFromShoppingList = null,
    onToggleFavourite = null,
    page = {},
    children = null,
    ...pageProps
  } = $props();

  const scope = $derived(store.scope);
  const listedIds = $derived(new Set(summaries.map((item) => item.id)));
</script>

<RecipeScopePage
  {...pageProps}
  {title}
  {searchScope}
  {held}
  view={scope.view}
  folds={scope.folds}
  {sorts}
  {reorderable}
  {listedIds}
  resetToken={`${store.favourites.actorId} ${scope.epoch}`}
  systems={listedSystems(held)}
  categories={playerCategoryOptions(held)}
  categoryShape={store.categoryShape}
  {selectedRecipeId}
  favouriteIds={store.favouriteIds}
  favouritesLocked={store.canEditFavourites === false}
  shoppingIds={store.shoppingEntries.map((entry) => entry.recipeId)}
  {worldClock}
  {systemImages}
  {newMark}
  {emptyIcon}
  {emptyTitle}
  {emptyHint}
  {onSelect}
  onSearch={(value) => scope.setSearch(value)}
  onReady={(tab) => scope.setReady(tab)}
  onSystem={(id) => scope.setSystem(id)}
  onCategories={(ids) => scope.setCategories(ids)}
  onTimes={(bands) => scope.setTimes(bands)}
  onSort={(sort) => scope.setSort(sort)}
  onGroup={(group) => scope.setGroup(group)}
  onFold={(key, folded) => scope.setFolded(key, folded)}
  onClear={() => scope.clear()}
  {onMove}
  {onAddToShoppingList}
  {onRemoveFromShoppingList}
  {onToggleFavourite}
  {...page}
  {children}
/>
