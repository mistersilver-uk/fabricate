<!-- Svelte 5 runes mode -->
<!--
  RecipeListRow is one selectable recipe in the left-column browser list, drawn as ListRow's
  selectable form: the 38px thumbnail leads, the status chip and where the recipe is filed are
  its meta, and the add-to-shopping-list and favourite buttons are its trailing controls, beside
  the row's button rather than inside it. Opening the row selects the recipe.

  The filing reads "Parent › Child" beside its crafting system's glyph. A recipe in the general
  category, or with none, is filed under its crafting system's name, so a row is never unfiled.
  The system name is the glyph's title, and the row's button names both for assistive technology.

  An uncraftable recipe (the danger tone — missing materials, or a check that refuses this
  character) is called out more emphatically: the row takes ListRow's danger tone, and the status
  icon moves onto the (dimmed) thumbnail as a pip, and the meta chip keeps the words.
  Every status that is not in progress reads in words in the meta chip, so a row says what it
  lacks without a tooltip. A recipe whose workpiece is in progress (`recipe.inProgress`) is
  mid-work, so the row states no status for it, as its detail does.
-->
<script>
  import ListRow from '../../components/ListRow.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import { statusChipTone } from '../../util/statusChipTone.js';
  import Chip from '../../components/Chip.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import { craftingRecipeStatus, craftingRowStatusLabel } from '../../util/craftingRecipeStatus.js';
  import { isNewlyLearned } from '../../../../systems/learnedWorldTime.js';

  let {
    recipe = null,
    selected = false,
    favourite = false,
    favouriteLocked = false,
    worldClock = null,
    onSelect = null,
    onAddToShoppingList = null,
    onToggleFavourite = null,
  } = $props();

  const id = $derived(String(recipe?.id ?? ''));
  const name = $derived(String(recipe?.name ?? ''));
  const systemName = $derived(String(recipe?.systemName ?? ''));
  // categoryLabel and categoryParent arrive on the summary; the default bucket is not named.
  const category = $derived(String(recipe?.category ?? ''));
  const categoryLabel = $derived(String(recipe?.categoryLabel ?? ''));
  const categoryParent = $derived(String(recipe?.categoryParent ?? ''));
  const showCategory = $derived(category !== '' && category !== 'general' && categoryLabel !== '');
  const filed = $derived(
    showCategory
      ? categoryParent !== ''
        ? `${categoryParent} › ${categoryLabel}`
        : categoryLabel
      : systemName
  );
  const status = $derived(String(recipe?.browseStatus ?? ''));
  const redacted = $derived(recipe?.redaction?.redacted === true);
  const isNew = $derived(
    !redacted &&
      isNewlyLearned({
        learnedAtWorld: recipe?.learnedAtWorld,
        now: worldClock?.now,
        secondsPerDay: worldClock?.secondsPerDay,
      })
  );
  const descriptor = $derived(craftingRecipeStatus(status));
  // Danger tone === the player cannot craft this (missing materials, or a check that refuses
  // this character). Gate the emphatic error treatment on the tone so the presentation map
  // stays the single source of truth for which statuses read as an error.
  const working = $derived(recipe?.inProgress === true);
  const uncraftable = $derived(descriptor.tone === 'danger' && !working);
  const rowLabel = $derived(craftingRowStatusLabel(recipe));
  const statusLabel = $derived(
    working
      ? localize('FABRICATE.App.Crafting.Iterative.InProgressBare')
      : localize(rowLabel.key, rowLabel.data)
  );
  const newLabel = $derived(isNew ? localize('FABRICATE.App.Crafting.Browser.NewRecipe') : '');
  const newHint = $derived(isNew ? localize('FABRICATE.App.Crafting.Browser.NewRecipeHint') : '');
  // The row's button is named by this alone, so it carries what the row shows.
  const openLabel = $derived(
    [name, statusLabel, newLabel, newHint, filed, showCategory ? systemName : '']
      .filter(Boolean)
      .join(', ')
  );
  const favouriteLabel = $derived(
    localize(
      favouriteLocked
        ? 'FABRICATE.App.Crafting.Browser.FavouriteNotOwner'
        : favourite
          ? 'FABRICATE.App.Crafting.Browser.Unfavourite'
          : 'FABRICATE.App.Crafting.Browser.Favourite'
    )
  );
  const addLabel = $derived(localize('FABRICATE.App.Crafting.Shopping.AddToList'));
</script>

{#snippet thumb()}
  <span class="crafting-recipe-row-thumb" class:is-uncraftable={uncraftable}>
    <span class="crafting-recipe-row-thumb-media">
      <Medallion {...resolveCraftingArt(recipe?.img)} alt="" size={38} />
    </span>
    {#if uncraftable}
      <span class="crafting-recipe-row-thumb-scrim" aria-hidden="true"></span>
      <span
        class="crafting-recipe-row-pip"
        data-crafting-status={status}
        role="img"
        aria-label={statusLabel}
        title={statusLabel}
      >
        <i class={descriptor.icon} aria-hidden="true"></i>
      </span>
    {/if}
  </span>
{/snippet}

{#snippet meta()}
  <span class="crafting-recipe-row-meta">
    {#if !working}
      <Chip
        density="list"
        truncate
        tone={statusChipTone(descriptor.tone)}
        icon={uncraftable ? '' : descriptor.icon}
        data-crafting-status={status}
        title={statusLabel}
      >
        {statusLabel}
      </Chip>
    {/if}
    {#if isNew}
      <Chip density="list" tone="accent" title={newHint} data-recipe-new>
        {newLabel}
      </Chip>
    {/if}
    <span class="crafting-recipe-row-filed" data-recipe-filed title={filed}>
      <i class="fas fa-layer-group crafting-recipe-row-system" title={systemName} aria-hidden="true"
      ></i>
      <span class="crafting-recipe-row-filed-text">{filed}</span>
    </span>
  </span>
{/snippet}

{#snippet actions()}
  <span class="crafting-recipe-row-actions">
    <IconButton
      class="crafting-recipe-row-add"
      icon="fas fa-cart-plus"
      ariaLabel={addLabel}
      onclick={() => onAddToShoppingList?.(id)}
    />
    <IconButton
      class="crafting-recipe-row-fav"
      icon={favourite ? 'fas fa-star' : 'far fa-star'}
      ariaLabel={favouriteLabel}
      pressed={favourite}
      unavailable={favouriteLocked}
      onclick={() => onToggleFavourite?.(id)}
    />
  </span>
{/snippet}

<ListRow
  class={['crafting-recipe-row', { 'is-selected': selected, 'is-uncraftable': uncraftable }]}
  role="listitem"
  data-recipe-id={id}
  data-selected={selected ? 'true' : 'false'}
  data-recipe-status={status}
  {name}
  density="default"
  tone={uncraftable ? 'danger' : 'neutral'}
  truncateName
  {selected}
  onOpen={() => onSelect?.(id)}
  openProps={{ class: 'crafting-recipe-row-main', 'aria-label': openLabel }}
  leading={thumb}
  {meta}
  trailing={redacted ? undefined : actions}
/>

<style>
  /* Keep natural row height inside the scrolling list flex column, so the list scrolls rather
     than squashing its rows. */
  :global(.crafting-recipe-row) {
    box-sizing: border-box;
    flex: 0 0 auto;
    width: 100%;
  }

  /* Thumbnail wrapper: a positioning context for the uncraftable scrim + pip. */
  .crafting-recipe-row-thumb {
    position: relative;
    flex: 0 0 auto;
    display: inline-flex;
  }

  .crafting-recipe-row-thumb-media {
    display: inline-flex;
  }

  /* Fade the artwork so the error pip reads as the focal point. */
  .crafting-recipe-row-thumb.is-uncraftable .crafting-recipe-row-thumb-media {
    opacity: 0.4;
  }

  /* Flat error wash over the dimmed thumbnail (matches the shared tile's 9px radius). */
  .crafting-recipe-row-thumb-scrim {
    position: absolute;
    inset: 0;
    border-radius: 9px;
    background: var(--fab-danger-soft);
    pointer-events: none;
  }

  /* The status icon, moved onto the thumbnail as a solid error pip. on-accent is a
     near-black foreground in every theme, legible over the mid-tone danger fill. */
  .crafting-recipe-row-pip {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    border: 1px solid var(--fab-danger-border);
    background: var(--fab-danger);
    color: var(--fab-on-accent);
    pointer-events: none;
  }

  .crafting-recipe-row-pip i {
    font-size: 11px;
    line-height: 1;
  }

  /* The status keeps its words: where the recipe is filed drops to a second line before it. */
  .crafting-recipe-row-meta {
    flex: 1 1 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-1) var(--fab-space-chip);
    min-width: 0;
  }

  /* One line that never wraps: the text gives up width first and ends in an ellipsis. */
  .crafting-recipe-row-filed {
    flex: 1 1 16ch;
    display: flex;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .crafting-recipe-row-system {
    flex: 0 0 auto;
  }

  .crafting-recipe-row-filed-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .crafting-recipe-row-actions {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
  }
</style>
