<!-- Svelte 5 runes mode -->
<!--
  RecentlyCraftedPage is the Recently crafted scope: `ScopeScreen` over the recipes this character
  has crafted that the listing still shows, each once, the latest craft first by default.

  Props: those of `ScopeScreen`, less its title, sorts and empty wording; `held` is the crafted
  summaries, latest first.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Button from '../../components/Button.svelte';
  import ScopeScreen from './ScopeScreen.svelte';

  let { store, ...rest } = $props();
</script>

<ScopeScreen
  {store}
  {...rest}
  title={localize('FABRICATE.App.Crafting.Column.Crafted')}
  sorts={['recent', 'name', 'craftable', 'favourites', 'shortest']}
  emptyIcon="fas fa-clock-rotate-left"
  emptyTitle={localize('FABRICATE.App.Crafting.Scope.Crafted.EmptyTitle')}
  emptyHint={localize('FABRICATE.App.Crafting.Scope.Crafted.EmptyHint')}
>
  <Button
    icon="fas fa-layer-group"
    data-crafting-scope-browse=""
    onclick={() => store.setScreen('library')}
  >
    {localize('FABRICATE.App.Crafting.Shopping.Browse')}
  </Button>
</ScopeScreen>
