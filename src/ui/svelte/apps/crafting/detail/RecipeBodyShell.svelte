<!-- Svelte 5 runes mode -->
<!--
  RecipeBodyShell is the shared composition every mode body reuses: the crafting-
  check card, the ingredient set/route selector with an optional hint (the routing hint) and a mode-specific results region (passed as the `results` snippet). The last-roll
  result box is the run summary's, drawn once in the right column. Centralising the layout keeps the four mode body files
  thin (they differ only in their results snippet + mode marker), which avoids the
  duplicated-lines that would otherwise fail the Sonar gate. The craft button lives
  in RecipeDetail as a fixed footer BELOW this scrolling body.
-->
<script>
  import IngredientSetSelector from './IngredientSetSelector.svelte';
  import CraftingCheckCard from './CraftingCheckCard.svelte';
  import UndiscoveredRequirements from './UndiscoveredRequirements.svelte';

  let {
    recipe = null,
    selectedSetId = null,
    onChoose = null,
    results = null,
    selectorHint = '',
  } = $props();

  const sets = $derived(Array.isArray(recipe?.ingredientSets) ? recipe.ingredientSets : []);
  const check = $derived(recipe?.check ?? null);
  // A teaser withholds the reading the set selector states, and hidden ingredients draw one tile.
  const redacted = $derived(recipe?.redaction?.redacted === true);
  const ingredientsHidden = $derived(
    redacted && (recipe?.redaction?.hiddenFields ?? []).includes('ingredients')
  );
</script>

<div class="crafting-body" data-crafting-body>
  <CraftingCheckCard {check} />
  {#if !redacted}
    <IngredientSetSelector {sets} {selectedSetId} {onChoose} hint={selectorHint} />
  {/if}
  {#if results}
    {@render results()}
  {/if}
  {#if ingredientsHidden}
    <UndiscoveredRequirements />
  {/if}
</div>

<style>
  .crafting-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }
</style>
