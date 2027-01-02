<!-- Svelte 5 runes mode -->
<!--
  NewlyLearnedPage is the Newly learned scope: `ScopeScreen` over the recipes the character
  learned within the last 14 days of world time, the most recently learned first by default. Every
  row is new, so none carries the New mark.

  Props: those of `ScopeScreen`, less its title, sorts and empty wording; `held` is the newly learned
  summaries.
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
  title={localize('FABRICATE.App.Crafting.Column.Newly')}
  sorts={['recent', 'name', 'craftable', 'favourites', 'shortest']}
  newMark={false}
  emptyIcon="fas fa-scroll"
  emptyTitle={localize('FABRICATE.App.Crafting.Scope.Newly.EmptyTitle')}
  emptyHint={localize('FABRICATE.App.Crafting.Scope.Newly.EmptyHint')}
>
  <Button
    icon="fas fa-layer-group"
    data-crafting-scope-browse=""
    onclick={() => store.setScreen('library')}
  >
    {localize('FABRICATE.App.Crafting.Shopping.Browse')}
  </Button>
</ScopeScreen>
