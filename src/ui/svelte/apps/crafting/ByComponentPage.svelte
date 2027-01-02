<!-- Svelte 5 runes mode -->
<!--
  ByComponentPage is the By component scope: `ScopeScreen` over the recipes that use or make the
  components ticked in the left column, each term a removable tag, grouped by what each recipe has
  of them and each row naming the ticked components it uses and makes. With nothing ticked it is
  every recipe the library lists, undiscovered ones included, since no term is hinted at.

  Props: those of `ScopeScreen`, less its title, held recipes and empty wording; `summaries` is
  every recipe the library lists.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import {
    componentTreeShape,
    groupByTerms,
    liveTerms,
    termMatcher,
    termKey,
    termRelation,
    toggleComponent,
  } from '../../../model/componentTerms.js';
  import { groupHeading, pageTitle, relationNote, termTags } from './componentTermWords.js';
  import ScopeScreen from './ScopeScreen.svelte';

  let { store, summaries = [], ...rest } = $props();

  const picks = $derived(store.componentPicks);
  const shape = $derived(componentTreeShape(store.components));
  const terms = $derived(liveTerms(shape, picks.terms));
  const matcher = $derived(termMatcher(shape, terms, picks.mode));
  const held = $derived(matcher ? summaries.filter(matcher) : summaries);
  const relationOf = $derived(termRelation(shape, terms));
  const ticked = $derived(terms.length > 0);
  const single = $derived(terms.length === 1 && terms[0].kind === 'component');

  // A removed tag takes its term away; a component's own term goes as a press on its row would.
  function removeTerm(tag) {
    if (tag.term.kind === 'component') picks.setTerms(toggleComponent(shape, terms, tag.term.id));
    else picks.setTerms(terms.filter((term) => term !== tag.term));
  }

  // A row the page keeps after it stopped matching is drawn as it was, so whether it still
  // matches is read from the recipes held now.
  const heldIds = $derived(new Set(held.map((item) => item.id)));
  const matching = (recipe) => heldIds.has(recipe.id);

  // A new tick is a new list, as a change of view is, so no row is kept in place. Ticked or
  // narrowed, the page offers Save all for the recipes it lists as matching.
  const page = $derived({
    saveAll: true,
    resetToken: `${store.favourites.actorId} ${store.scope.epoch} ${picks.mode} ${terms.map(termKey)}`,
    total: summaries.length,
    scopeTags: {
      tags: termTags(shape, terms, localize),
      onRemove: removeTerm,
      onClear: () => picks.setTerms([]),
    },
    autoGroups: ticked
      ? (rows) =>
          groupByTerms(rows, shape, terms, matching).map((group) => ({
            ...group,
            ...groupHeading(group.relation, localize),
          }))
      : null,
    rowNote: ticked
      ? (recipe) =>
          matching(recipe) ? relationNote(shape, relationOf(recipe), single, localize) : ''
      : null,
  });
</script>

<ScopeScreen
  {store}
  {...rest}
  {held}
  {summaries}
  {page}
  title={pageTitle(shape, terms, localize)}
  searchScope={localize('FABRICATE.App.Crafting.Components.SearchScope')}
  emptyIcon="fas fa-cubes"
  emptyTitle={localize('FABRICATE.App.Crafting.Components.EmptyTitle')}
  emptyHint={localize('FABRICATE.App.Crafting.Components.EmptyHint')}
/>
