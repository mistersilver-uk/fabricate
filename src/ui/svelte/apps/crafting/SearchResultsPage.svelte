<!-- Svelte 5 runes mode -->
<!--
  SearchResultsPage is what "Find any recipe" opens: `ScopeScreen` over every recipe the library
  lists, with the typed text in its search field, A to Z by default.

  Props: those of `ScopeScreen`, less its title, sorts and empty wording; `held` is every listed
  summary.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import ScopeScreen from './ScopeScreen.svelte';

  let { store, ...rest } = $props();
</script>

<ScopeScreen
  {store}
  {...rest}
  title={localize('FABRICATE.App.Crafting.Workshop.SearchResults')}
  searchScope={localize('FABRICATE.App.Crafting.Workshop.SearchScope')}
  emptyIcon="fas fa-magnifying-glass"
  emptyTitle={localize('FABRICATE.App.Crafting.Workshop.SearchEmptyTitle')}
  emptyHint={localize('FABRICATE.App.Crafting.Workshop.SearchEmptyHint')}
/>
