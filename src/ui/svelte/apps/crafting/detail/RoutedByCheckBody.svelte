<!-- Svelte 5 runes mode -->
<!--
  RoutedByCheckBody renders a routed-by-check recipe: the (mandatory) crafting
  check decides which outcome tier is awarded, so the body pairs the inputs IO
  table with the per-tier OutcomeTierTable instead of a single fixed output list.
  Shared composition (set selector, check card, roll box, craft button) lives in
  RecipeBodyShell.
-->
<script>
  import RecipeBodyShell from './RecipeBodyShell.svelte';
  import IoTable from './IoTable.svelte';
  import OutcomeTierTable from './OutcomeTierTable.svelte';

  let {
    recipe = null,
    selectedSetId = null,
    craftability = null,
    rollResult = null,
    onChoose = null,
    onChooseOption = null,
    // The requirement rail's interaction state, spread straight onto
    // IoTable. One cohesive value rather than eight props threaded through four
    // bodies; `{}` renders a read-only rail with no chooser.
    rail = {},
  } = $props();

  // The engine's record of the tier the roll routed through, a failing tier included. A reply
  // that shows no roll (a secret or blind one) carries none, so nothing is marked.
  const reachedId = $derived(rollResult?.checkResult?.data?.outcomeId ?? null);
</script>

<div data-recipe-mode="routedByCheck">
  <RecipeBodyShell {recipe} {selectedSetId} {rollResult} {onChoose}>
    {#snippet results()}
      <IoTable {craftability} result={null} {onChooseOption} {...rail} />
      <OutcomeTierTable tiers={recipe?.outcomeTiers ?? []} {reachedId} />
    {/snippet}
  </RecipeBodyShell>
</div>
