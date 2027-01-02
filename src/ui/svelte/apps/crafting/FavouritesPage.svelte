<!-- Svelte 5 runes mode -->
<!--
  FavouritesPage is the Favourites scope: `RecipeScopePage` over the top-bar character's favourites
  in the order they set, wired to the crafting store's favourites and scope view. An unstarred row
  stays in place until the view changes, and up and down buttons reorder the list.

  Props:
  | prop | contract |
  | --- | --- |
  | `store` | the crafting store, for the scope view, the favourites and the shopping list |
  | `held` | the favourites' summaries, in the player's order |
  | `summaries` | every recipe the library lists |
  | `selectedRecipeId`, `worldClock` | the open recipe and the clock the rows' New chip reads |

  Callbacks: `onSelect(id)`, `onAddToShoppingList(id)`, `onRemoveFromShoppingList(id)` and
  `onToggleFavourite(id)`, each a row's; the last is the caller's, which announces it.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import { listedSystems } from '../../../model/craftingLibraryFilters.js';
  import { playerCategoryOptions } from '../../../model/playerCategoryFilter.js';
  import Button from '../../components/Button.svelte';
  import RecipeScopePage from './RecipeScopePage.svelte';

  let {
    store,
    held = [],
    summaries = [],
    selectedRecipeId = null,
    worldClock = null,
    onSelect = null,
    onAddToShoppingList = null,
    onRemoveFromShoppingList = null,
    onToggleFavourite = null,
  } = $props();

  const scope = $derived(store.scope);
  const listedIds = $derived(new Set(summaries.map((item) => item.id)));
</script>

<RecipeScopePage
  title={localize('FABRICATE.App.Crafting.Column.Favourites')}
  {held}
  view={scope.view}
  sorts={['manual', 'name', 'craftable', 'shortest']}
  reorderable={store.canEditFavourites !== false}
  {listedIds}
  resetToken={`${store.favourites.actorId} ${scope.epoch}`}
  systems={listedSystems(held)}
  categories={playerCategoryOptions(held)}
  {selectedRecipeId}
  favouriteIds={store.favouriteIds}
  favouritesLocked={store.canEditFavourites === false}
  shoppingIds={store.shoppingEntries.map((entry) => entry.recipeId)}
  {worldClock}
  emptyTitle={localize('FABRICATE.App.Crafting.Scope.Favourites.EmptyTitle')}
  emptyHint={localize('FABRICATE.App.Crafting.Scope.Favourites.EmptyHint')}
  {onSelect}
  onSearch={(value) => scope.setSearch(value)}
  onReady={(tab) => scope.setReady(tab)}
  onSystem={(id) => scope.setSystem(id)}
  onCategory={(category) => scope.setCategory(category)}
  onTimes={(bands) => scope.setTimes(bands)}
  onSort={(sort) => scope.setSort(sort)}
  onMove={(id, step) =>
    store.favourites.move(
      id,
      held.map((item) => item.id),
      step
    )}
  {onAddToShoppingList}
  {onRemoveFromShoppingList}
  {onToggleFavourite}
>
  <Button
    icon="fas fa-layer-group"
    data-crafting-scope-browse=""
    onclick={() => store.setScreen('library')}
  >
    {localize('FABRICATE.App.Crafting.Shopping.Browse')}
  </Button>
</RecipeScopePage>
