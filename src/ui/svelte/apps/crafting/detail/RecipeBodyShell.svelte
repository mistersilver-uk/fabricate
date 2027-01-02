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
  import { recipeView } from '../../../gc/groupViews.js';
  import GcBlocks from '../../../gc/GcBlocks.svelte';

  import IngredientSetSelector from './IngredientSetSelector.svelte';
  import CraftingCheckCard from './CraftingCheckCard.svelte';

  let {
    recipe = null,
    selectedSetId = null,
    onChoose = null,
    results = null,
    selectorHint = '',
  } = $props();

  const sets = $derived(Array.isArray(recipe?.ingredientSets) ? recipe.ingredientSets : []);
  const check = $derived(recipe?.check ?? null);

  const blocks = $derived(recipeView(recipe)?.blocks ?? []);
  const notices = $derived(blocks.filter((b) => b.t === 'notice'));
  const strips = $derived(blocks.filter((b) => b.t !== 'notice'));
</script>

<div class="crafting-body" data-crafting-body>
  {#if notices.length}<GcBlocks blocks={notices} />{/if}
  <CraftingCheckCard {check} />
  {#if strips.length}<GcBlocks blocks={strips} />{/if}
  <IngredientSetSelector {sets} {selectedSetId} {onChoose} hint={selectorHint} />
  {#if results}
    {@render results()}
  {/if}
</div>

<style>
  .crafting-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }
</style>
