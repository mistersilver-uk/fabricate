<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the crafting view's own recipe row, reused by the library and the scope pages, not a primitive for other screens -->
<!--
  RecipeListRow is one selectable recipe in the left-column browser list, drawn as ListRow's dense
  selectable form: a 30px thumbnail leads, the name carries the New chip beside it, the status and
  where the recipe is filed are one meta line, and the shopping-list and favourite buttons are its
  trailing controls, beside the row's button rather than inside it. Opening the row selects the
  recipe.

  Every row keeps the neutral tone: the status is a glyph with plain toned text, never a wash.
  `craftingRowStatus` chooses the tone and glyph from the recipe's kind of shortfall, and the
  words always say it too, so colour is never the only signal. A redacted row states only that it
  is for the GM to say, and draws no New mark and no shopping-list button, only the favourite star.

  The filing reads "Parent › Child" beside its crafting system's glyph. A recipe in the general
  category, or with none, is filed under its crafting system's name, so a row is never unfiled.
  The glyph is the system's own picture when it has one (`systemImg`). The system name is the glyph's title, and the row's button names both for assistive technology.
  Under a group heading that already says where (`filedIn` `category` or `system`) the glyph is
  not drawn, and under a category heading the filing names only the child category, or nothing.
  Under a system heading a general or uncategorised row names nothing, since the heading is its filing.

  A `note`, such as the ticked components a recipe uses, follows the status on the meta line.

  While a time filter is on (`showTime`) the meta line ends with the recipe's time to make, never
  for a redacted row.

  The cart button is pressed while the recipe is on the shopping list, and pressing it then takes
  it off through the caller's remove.

  A `gone` row is one the player's own action took out of its list: it keeps its place, says "No
  longer in this list" where the status was, and draws no New mark.

  A list the player orders passes `reorder` (`{ canUp, canDown, onUp(id), onDown(id) }`), which
  draws a move-up and a move-down button before the cart, and one that may take recipes out of it
  passes `remove` (`{ label, onRemove(id) }`), which draws a remove button after the star.
-->
<script>
  import ListRow from '../../components/ListRow.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import Chip from '../../components/Chip.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import { minutesLabel } from './timeBandLabels.js';
  import { recipeStatusView } from './recipeRowStatus.js';
  import { isNewlyLearned } from '../../../../systems/learnedWorldTime.js';

  let {
    recipe = null,
    selected = false,
    favourite = false,
    favouriteLocked = false,
    inShoppingList = false,
    worldClock = null,
    newMark = true,
    showTime = false,
    systemImg = null,
    onSelect = null,
    onAddToShoppingList = null,
    onRemoveFromShoppingList = null,
    onToggleFavourite = null,
    reorder = null,
    remove = null,
    gone = false,
    filedIn = null,
    note = '',
  } = $props();

  const id = $derived(String(recipe?.id ?? ''));
  const name = $derived(String(recipe?.name ?? ''));
  const systemName = $derived(String(recipe?.systemName ?? ''));
  // categoryLabel and categoryParent arrive on the summary; the default bucket is not named.
  const category = $derived(String(recipe?.category ?? ''));
  const categoryLabel = $derived(String(recipe?.categoryLabel ?? ''));
  const categoryParent = $derived(String(recipe?.categoryParent ?? ''));
  const showCategory = $derived(category !== '' && category !== 'general' && categoryLabel !== '');
  const underHeading = $derived(filedIn === 'category' || filedIn === 'system');
  const filed = $derived(
    filedIn === 'category'
      ? categoryParent !== '' && showCategory
        ? categoryLabel
        : ''
      : showCategory
        ? categoryParent !== ''
          ? `${categoryParent} › ${categoryLabel}`
          : categoryLabel
        : underHeading
          ? ''
          : systemName
  );
  const status = $derived(String(recipe?.browseStatus ?? ''));
  const redacted = $derived(recipe?.redaction?.redacted === true);
  const isNew = $derived(
    newMark &&
      !redacted &&
      !gone &&
      isNewlyLearned({
        learnedAtWorld: recipe?.learnedAtWorld,
        now: worldClock?.now,
        secondsPerDay: worldClock?.secondsPerDay,
      })
  );
  // A withheld time is never drawn, so a teaser row says nothing of how long it takes.
  const timeText = $derived(
    showTime && !redacted && !gone ? minutesLabel(recipe?.durationMinutes, localize) : ''
  );
  const view = $derived(recipeStatusView(recipe, localize));
  const descriptor = $derived(view.descriptor);
  const statusLabel = $derived(view.label);
  const newLabel = $derived(isNew ? localize('FABRICATE.App.Crafting.Browser.NewRecipe') : '');
  const newHint = $derived(isNew ? localize('FABRICATE.App.Crafting.Browser.NewRecipeHint') : '');
  // The row's button is named by this alone, so it carries what the row shows.
  const openLabel = $derived(
    [
      name,
      gone ? localize('FABRICATE.App.Crafting.Scope.Gone') : statusLabel,
      note,
      newLabel,
      newHint,
      filed,
      showCategory ? systemName : '',
    ]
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
  const moveLabel = (key) => localize(key, { name });
  const addLabel = $derived(
    localize(
      inShoppingList
        ? 'FABRICATE.App.Crafting.Shopping.RemoveFromList'
        : 'FABRICATE.App.Crafting.Shopping.AddToList'
    )
  );
</script>

{#snippet thumb()}
  <Medallion {...resolveCraftingArt(recipe?.img)} alt="" size={30} />
{/snippet}

{#snippet badges()}
  {#if isNew}
    <Chip density="list" tone="accent" title={newHint} data-recipe-new>
      {newLabel}
    </Chip>
  {/if}
{/snippet}

{#snippet meta()}
  <span class="crafting-recipe-row-meta">
    {#if gone}
      <span class="crafting-recipe-row-gone" data-recipe-gone>
        {localize('FABRICATE.App.Crafting.Scope.Gone')}
      </span>
    {:else}
      <Chip
        class="crafting-recipe-row-status"
        density="list"
        emphasis="plain"
        truncate
        tone={view.tone}
        icon={descriptor.icon}
        data-crafting-status={status}
        data-status-kind={descriptor.kind}
        title={statusLabel}
      >
        {statusLabel}
      </Chip>
      {#if note}
        <span class="crafting-recipe-row-note" data-recipe-note title={note}>{note}</span>
      {/if}
      <span class="crafting-recipe-row-filed" data-recipe-filed title={filed} hidden={!filed}>
        {#if underHeading}{:else if systemImg}
          <img
            class="crafting-recipe-row-system crafting-recipe-row-system-img"
            src={systemImg}
            alt=""
            title={systemName}
          />
        {:else}
          <i
            class="fas fa-layer-group crafting-recipe-row-system"
            title={systemName}
            aria-hidden="true"
          ></i>
        {/if}
        <span class="crafting-recipe-row-filed-text">{filed}</span>
      </span>
      {#if timeText}
        <span class="crafting-recipe-row-time" data-recipe-time>
          <i class="fas fa-clock" aria-hidden="true"></i>
          <span class="visually-hidden">{localize('FABRICATE.App.Crafting.Detail.Duration')}:</span>
          <span class="crafting-recipe-row-time-text">{timeText}</span>
        </span>
      {/if}
    {/if}
  </span>
{/snippet}

{#snippet actions()}
  <span class="crafting-recipe-row-actions">
    {#if reorder}
      <span class="crafting-recipe-row-order">
        <IconButton
          class="crafting-recipe-row-up"
          role="ghost"
          size="20"
          icon="fas fa-chevron-up"
          ariaLabel={moveLabel('FABRICATE.App.Crafting.Scope.MoveUp')}
          disabled={!reorder.canUp}
          onclick={() => reorder.onUp?.(id)}
        />
        <IconButton
          class="crafting-recipe-row-down"
          role="ghost"
          size="20"
          icon="fas fa-chevron-down"
          ariaLabel={moveLabel('FABRICATE.App.Crafting.Scope.MoveDown')}
          disabled={!reorder.canDown}
          onclick={() => reorder.onDown?.(id)}
        />
      </span>
    {/if}
    {#if !redacted}
      <IconButton
        class="crafting-recipe-row-add"
        icon={inShoppingList ? 'fas fa-cart-shopping' : 'fas fa-cart-plus'}
        ariaLabel={addLabel}
        pressed={inShoppingList}
        onclick={() =>
          inShoppingList ? onRemoveFromShoppingList?.(id) : onAddToShoppingList?.(id)}
      />
    {/if}
    <IconButton
      class="crafting-recipe-row-fav"
      icon={favourite ? 'fas fa-star' : 'far fa-star'}
      ariaLabel={favouriteLabel}
      pressed={favourite}
      unavailable={favouriteLocked}
      onclick={() => onToggleFavourite?.(id)}
    />
    {#if remove}
      <IconButton
        class="crafting-recipe-row-remove"
        icon="fas fa-xmark"
        ariaLabel={remove.label}
        onclick={() => remove.onRemove?.(id)}
      />
    {/if}
  </span>
{/snippet}

<ListRow
  class={['crafting-recipe-row', { 'is-selected': selected }]}
  role="listitem"
  data-recipe-id={id}
  data-selected={selected ? 'true' : 'false'}
  data-recipe-status={status}
  {name}
  nameClass="crafting-recipe-row-name"
  density="dense"
  truncateName
  {selected}
  muted={gone}
  onOpen={() => onSelect?.(id)}
  openProps={{ class: 'crafting-recipe-row-main', 'aria-label': openLabel }}
  leading={thumb}
  badges={isNew ? badges : null}
  {meta}
  trailing={actions}
/>

<style>
  /* Keep natural row height inside the scrolling list flex column, so the list scrolls rather
     than squashing its rows. */
  :global(.crafting-recipe-row) {
    box-sizing: border-box;
    flex: 0 0 auto;
    width: 100%;
  }

  /* The name takes no more than its own width, so the New mark sits beside it. */
  :global(.crafting-recipe-row-name) {
    max-width: max-content;
  }

  /* A plain chip keeps its inset, so the glyph is pulled back to line up under the name. */
  :global(.crafting-recipe-row-status) {
    flex: 0 0.0001 auto;
    margin-inline-start: calc(-1 * var(--fab-space-2));
  }

  /* One line: the filing gives way first, then the time, and the status keeps its words longest. */
  .crafting-recipe-row-meta {
    flex: 1 1 auto;
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* One line that never wraps: the text gives up width first and ends in an ellipsis. */
  /* What the row has of the ticked components gives way after the filing and before the status. */
  .crafting-recipe-row-note {
    flex: 0 1000 auto;
    min-width: 0;
    overflow: hidden;
    font-size: 11px;
    color: var(--fab-text-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .crafting-recipe-row-filed {
    flex: 0 100000 auto;
    display: flex;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  /* The time follows the filing. When the row is short the filing gives way first, then the time
     ends in an ellipsis, and the status keeps its words longest: the shrink weights are 100, 10
     and 1, and each item may shrink to nothing, so nothing overflows. */
  .crafting-recipe-row-filed[hidden] {
    display: none;
  }

  .crafting-recipe-row-time {
    flex: 0 1 auto;
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
    font-size: 11px;
    color: var(--fab-text-muted);
    white-space: nowrap;
  }

  .crafting-recipe-row-time i {
    flex: none;
  }

  .crafting-recipe-row-time-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .crafting-recipe-row-system {
    flex: 0 0 auto;
  }

  /* The system's own picture stands where its glyph would, at the filing line's text size. */
  .crafting-recipe-row-system-img {
    width: 1.25em;
    height: 1.25em;
    border-radius: 6px;
    object-fit: cover;
  }

  .crafting-recipe-row-filed-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .crafting-recipe-row-gone {
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .crafting-recipe-row-order {
    display: inline-flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .crafting-recipe-row-actions {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
  }
</style>
