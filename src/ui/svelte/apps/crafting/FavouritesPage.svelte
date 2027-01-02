<!-- Svelte 5 runes mode -->
<!--
  FavouritesPage is the Favourites scope: `ScopeScreen` over the top-bar character's favourites in
  the order they set. An unstarred row stays in place until the view changes, and up and down
  buttons reorder the list.

  Props: those of `ScopeScreen`, less its title, sorts and empty wording, and `held`, the
  favourites' summaries in the player's order.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Button from '../../components/Button.svelte';
  import ScopeScreen from './ScopeScreen.svelte';

  let { store, held = [], ...rest } = $props();
</script>

<ScopeScreen
  {store}
  {held}
  {...rest}
  title={localize('FABRICATE.App.Crafting.Column.Favourites')}
  sorts={['manual', 'name', 'craftable', 'favourites', 'shortest']}
  reorderable={store.canEditFavourites !== false}
  emptyTitle={localize('FABRICATE.App.Crafting.Scope.Favourites.EmptyTitle')}
  emptyHint={localize('FABRICATE.App.Crafting.Scope.Favourites.EmptyHint')}
  onMove={(id, step) =>
    store.favourites.move(
      id,
      held.map((item) => item.id),
      step
    )}
>
  <Button
    icon="fas fa-layer-group"
    data-crafting-scope-browse=""
    onclick={() => store.setScreen('library')}
  >
    {localize('FABRICATE.App.Crafting.Shopping.Browse')}
  </Button>
</ScopeScreen>
