<!-- Svelte 5 runes mode -->
<!--
  RecipeCard is one recipe on a workshop shelf: its art beside its name and a two-line effect, and
  under a divider its status and time. Opening it selects the recipe.

  A redacted recipe states only that it is for the GM to say: its effect and time are withheld by
  the summary. A shelf card carries no New mark, as the prototype's cards carry none.

  Props: `recipe` (a listing summary) and `selected`; callback `onSelect(id)`.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import { recipeCardTime } from './recipeCardTime.js';
  import { recipeStatusView } from './recipeRowStatus.js';
  import WorkshopCard from './WorkshopCard.svelte';

  let { recipe = null, selected = false, onSelect = null } = $props();

  const id = $derived(String(recipe?.id ?? ''));
  const redacted = $derived(recipe?.redaction?.redacted === true);
  const tile = $derived(resolveCraftingArt(recipe?.img));
  const view = $derived(recipeStatusView(recipe, localize));
  const time = $derived(redacted ? '' : recipeCardTime(recipe?.durationMinutes));
  const effect = $derived(String(recipe?.description ?? ''));
  const label = $derived([recipe?.name, view.label, time].filter(Boolean).join(', '));
</script>

{#snippet art()}
  <Medallion art={tile.art} icon={tile.icon} alt="" size={44} />
{/snippet}

{#snippet words()}
  <span class="workshop-card-effect" data-workshop-card-effect>{effect}</span>
{/snippet}

{#snippet foot()}
  <span class="workshop-card-foot-row">
    <Chip
      density="list"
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
{/snippet}

<WorkshopCard
  name={String(recipe?.name ?? '')}
  {label}
  {selected}
  onOpen={() => onSelect?.(id)}
  {art}
  words={effect ? words : null}
  {foot}
  data-recipe-id={id}
  data-recipe-status={String(recipe?.browseStatus ?? '')}
/>

<style>
  /* Two lines of effect, held even when the text is shorter, so the footer sits in the same place
     on every card. */
  .workshop-card-effect {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    min-height: 2lh;
    overflow: hidden;
    font-size: 12px;
    color: var(--fab-text-secondary);
  }

  .workshop-card-foot-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .workshop-card-time {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--fab-space-chip);
    font-size: 11px;
    color: var(--fab-text-muted);
  }
</style>
