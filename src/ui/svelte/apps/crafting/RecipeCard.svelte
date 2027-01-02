<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the workshop's recipe card, ListRow's card layout filled with a recipe's art, effect, status and time; not a primitive for other screens -->
<!--
  RecipeCard is one recipe on a workshop shelf: its art over its name and New mark, a two-line
  effect, and a strip with its status and time. Opening it selects the recipe.

  A redacted recipe states only that it is for the GM to say: its effect and time are withheld by
  the summary, and the card draws no New mark.

  Props: `recipe` (a listing summary), `selected`, `worldClock` (the clock the New mark reads);
  callback `onSelect(id)`.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import { isNewlyLearned } from '../../../../systems/learnedWorldTime.js';
  import { recipeCardTime } from './recipeCardTime.js';
  import { recipeStatusView } from './recipeRowStatus.js';

  let { recipe = null, selected = false, worldClock = null, onSelect = null } = $props();

  const id = $derived(String(recipe?.id ?? ''));
  const redacted = $derived(recipe?.redaction?.redacted === true);
  const isNew = $derived(
    !redacted &&
      isNewlyLearned({
        learnedAtWorld: recipe?.learnedAtWorld,
        now: worldClock?.now,
        secondsPerDay: worldClock?.secondsPerDay,
      })
  );
  const view = $derived(recipeStatusView(recipe, localize));
  const time = $derived(redacted ? '' : recipeCardTime(recipe?.durationMinutes));
  const effect = $derived(String(recipe?.description ?? ''));
  const newLabel = $derived(localize('FABRICATE.App.Crafting.Browser.NewRecipe'));
  const openLabel = $derived(
    [recipe?.name, view.label, isNew ? newLabel : '', time].filter(Boolean).join(', ')
  );
</script>

{#snippet thumb()}
  <Medallion {...resolveCraftingArt(recipe?.img)} alt="" size={44} />
{/snippet}

{#snippet badges()}
  <Chip
    density="list"
    tone="accent"
    title={localize('FABRICATE.App.Crafting.Browser.NewRecipeHint')}
    data-recipe-new
  >
    {newLabel}
  </Chip>
{/snippet}

{#snippet meta()}
  <span class="workshop-card-effect" data-workshop-card-effect>{effect}</span>
{/snippet}

<ListRow
  layout="card"
  name={String(recipe?.name ?? '')}
  truncateName
  {selected}
  class="workshop-card"
  data-recipe-id={id}
  data-recipe-status={String(recipe?.browseStatus ?? '')}
  onOpen={() => onSelect?.(id)}
  openProps={{ class: 'workshop-card-open', 'aria-label': openLabel }}
  leading={thumb}
  badges={isNew ? badges : null}
  meta={effect ? meta : null}
>
  <span class="workshop-card-foot">
    <Chip
      density="list"
      emphasis="plain"
      truncate
      tone={view.tone}
      icon={view.descriptor.icon}
      data-crafting-status={String(recipe?.browseStatus ?? '')}
      data-status-kind={view.descriptor.kind}
      title={view.label}
    >
      {view.label}
    </Chip>
    {#if time}
      <span class="workshop-card-time" data-workshop-card-time>
        <i class="fas fa-clock" aria-hidden="true"></i>
        {time}
      </span>
    {/if}
  </span>
</ListRow>

<style>
  /* The card fills its shelf slot, so every card on a shelf is as tall as the tallest. */
  :global(.workshop-card) {
    box-sizing: border-box;
    height: 100%;
  }

  /* Two lines of effect, held even when the text is shorter, so the status strip sits in the
     same place on every card. */
  .workshop-card-effect {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    min-height: 2lh;
    overflow: hidden;
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .workshop-card-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .workshop-card-time {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    font-size: 11px;
    color: var(--fab-text-muted);
  }
</style>
