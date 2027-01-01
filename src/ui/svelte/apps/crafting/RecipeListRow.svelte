<!-- Svelte 5 runes mode -->
<!--
  RecipeListRow is one selectable recipe in the left-column browser list, drawn as ListRow's
  selectable form: the 38px thumbnail leads, the system, status chip and category are its
  meta, and the favourite and add-to-shopping-list buttons are its trailing controls, beside
  the row's button rather than inside it. Opening the row selects the recipe.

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
  // GM-authored category. The badge is neutral grouping metadata, shown
  // only for a real (non-`general`) category so the default bucket is not tagged
  // with a redundant "General" chip. categoryLabel arrives pre-localized on the model.
  const category = $derived(String(recipe?.category ?? ''));
  const categoryLabel = $derived(String(recipe?.categoryLabel ?? ''));
  const showCategory = $derived(category !== '' && category !== 'general');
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
  const openLabel = $derived([name, statusLabel, newLabel, newHint].filter(Boolean).join(', '));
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
    <span class="crafting-recipe-row-filed">
      <span class="crafting-recipe-row-system" title={systemName}>{systemName}</span>
      {#if showCategory}
        <span class="crafting-recipe-row-category" title={categoryLabel}>{categoryLabel}</span>
      {/if}
    </span>
  </span>
{/snippet}

{#snippet actions()}
  <span class="crafting-recipe-row-actions">
    <button
      type="button"
      class="crafting-recipe-row-fav"
      class:is-active={favourite}
      class:is-locked={favouriteLocked}
      aria-pressed={favourite}
      aria-disabled={favouriteLocked}
      title={favouriteLabel}
      aria-label={favouriteLabel}
      data-keyboard-focus="true"
      onclick={() => !favouriteLocked && onToggleFavourite?.(id)}
    >
      <i class="fas fa-star" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class="crafting-recipe-row-add"
      title={addLabel}
      aria-label={addLabel}
      data-keyboard-focus="true"
      onclick={() => onAddToShoppingList?.(id)}
    >
      <i class="fas fa-cart-plus" aria-hidden="true"></i>
    </button>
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

  /* One line that never wraps: the system name gives up width first. */
  .crafting-recipe-row-filed {
    flex: 1 1 16ch;
    display: flex;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
  }

  .crafting-recipe-row-system {
    /* The lower-value meta token: it gives up width first so the category badge
       keeps its floor before the system name truncates. It does not
       grow, so the category follows it on a wide row. */
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  /* Neutral category badge: grouping metadata, explicitly not a status
     tone. Neutral theme tokens only. It does not shrink and holds at least 6ch, and
     truncates with an ellipsis + hover title at half its line so a long custom category name
     cannot blow out the row. */
  .crafting-recipe-row-category {
    box-sizing: border-box;
    flex: 0 0 auto;
    min-width: 6ch;
    max-width: min(9rem, 50%);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 1px var(--fab-space-chip);
    border: 1px solid var(--fab-border);
    border-radius: 999px;
    background: var(--fab-surface-raised);
    color: var(--fab-text-muted);
    font-size: 11px;
  }

  .crafting-recipe-row-actions {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
  }

  .crafting-recipe-row-fav,
  .crafting-recipe-row-add {
    box-sizing: border-box;
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    min-height: 34px;
    padding: 0;
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-surface);
    color: var(--fab-text-muted);
    cursor: pointer;
  }

  .crafting-recipe-row-fav:hover,
  .crafting-recipe-row-add:hover {
    background: var(--fab-surface-raised);
    color: var(--fab-text);
  }

  .crafting-recipe-row-fav:focus-visible,
  .crafting-recipe-row-add:focus-visible {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  /* An active favourite takes the selected face, keeping its gold edge and ink. */
  .crafting-recipe-row-fav.is-active {
    border-color: var(--fab-warning-border);
    background: var(--fab-surface-active);
    color: var(--fab-warning-text);
  }

  .crafting-recipe-row-fav.is-active:hover {
    color: var(--fab-warning-text);
  }

  .crafting-recipe-row-fav.is-locked {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
