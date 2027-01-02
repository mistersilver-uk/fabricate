<!-- Svelte 5 runes mode -->
<!--
  RecipeDetailHeader is the shared header for every recipe-detail mode, over the mode's body, which
  it takes as `children`. The identity row stays in view: the pane's one Craft primary and its chips
  (where the recipe is filed, its time and its status). The rest scrolls with the body: the flavor text, the Favourite and Add to shopping list actions, and the blocking-reasons callout
  (when the recipe is not craftable), which names a shortfall and offers Add to shopping list in
  place of the action row's.
  For a redaction teaser it shows the generic identity, the Favourite action, and a callout when its
  ingredients are hidden, or the discovery hint when they are not, never another action or a shortfall; the body beneath draws the sections the teaser shows.

  Props: `recipe`, `authorityRefusal` (the localized refusal, or `''`), `canCraft` (the live
  craftability: `true`, `false`, or `null` when nothing evaluated it), `craftability` (the live
  reading itself, whose per-requirement figures the shortfall notice states), `craftLabel` (the commit
  verb, or `''` when there is none, which renders no primary), `craftUnavailable` (the Craft primary
  stays in place but cannot be pressed, and says why with the status wording), `busy`, `onCraft`, and
  `primaryIcon` / `primaryHook` (the primary's glyph and `data-*` hook when it is not the Craft
  verb: a hook names a primary that rolls nothing, so it takes no roll-prompt origin), and
  `choiceReason` (the localized reason a chosen short band frame blocks the craft, or `''`),
  `summary` (the library row's summary, so both word a status alike and read its learn time),
  `worldClock` (`{ now, secondsPerDay }`), `favourite`, `favouriteLocked` (the viewer may not
  change this character's favourites), `inShoppingList`, and `onToggleFavourite` /
  `onAddToShoppingList` (each called with the recipe's id) and `onOpenShoppingList`, and `saver`
  (`SaveToCollection`'s, or null where the viewer may not edit the character's collections).
  An iterative recipe holding a workpiece (`recipe.iterative.workpiece`) is mid-work, so the header
  states no status, scrim or blocker for it.
-->
<script>
  import PlayerDetailHeader from '../PlayerDetailHeader.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import { withRollPromptOrigin } from '../../util/rollPromptOrigin.js';
  import { statusChipTone } from '../../util/statusChipTone.js';
  import Button from '../../components/Button.svelte';
  import Callout from '../../components/Callout.svelte';
  import Chip from '../../components/Chip.svelte';
  import Notice from '../../components/Notice.svelte';
  import { collectionsHolding } from '../../../model/recipeCollectionView.js';
  import SaveToCollection from './SaveToCollection.svelte';
  import {
    craftingRecipeStatus,
    craftingRowStatus,
    craftingRowStatusLabel,
  } from '../../util/craftingRecipeStatus.js';
  import { learnedAgo, shortfallNotice } from './recipeShortfall.js';
  import {
    BROWSE_BLOCKING_REASON_KEYS,
    CRAFTING_BROWSE_STATUS,
  } from '../../../presenters/craftingBrowseStatus.js';
  import { TIME_UNITS, formatTimeRequirementCompact } from '../../util/localizedRecipeDuration.js';

  let {
    recipe = null,
    authorityRefusal = '',
    canCraft = null,
    craftability = null,
    craftLabel = '',
    craftUnavailable = false,
    busy = false,
    onCraft = null,
    primaryIcon = '',
    primaryHook = '',
    choiceReason = '',
    summary = null,
    worldClock = null,
    favourite = false,
    favouriteLocked = false,
    inShoppingList = false,
    onToggleFavourite = null,
    onAddToShoppingList = null,
    onOpenShoppingList = null,
    saver = null,
    children = null,
  } = $props();

  const id = $derived(String(recipe?.id ?? ''));
  const name = $derived(String(recipe?.name ?? ''));
  // Where the recipe is filed: its system, then its category under any parent. `general` is the
  // default bucket and names nothing.
  const categoryPath = $derived.by(() => {
    const category = String(recipe?.category ?? '');
    if (!category || category === 'general') return '';
    const label = String(recipe?.categoryLabel ?? '');
    const parent = String(recipe?.categoryParent ?? '');
    return parent
      ? localize('FABRICATE.App.Crafting.Detail.CategoryPath', { parent, category: label })
      : label;
  });
  const systemName = $derived(String(recipe?.systemName ?? ''));
  const filed = $derived(
    systemName && categoryPath
      ? localize('FABRICATE.App.Crafting.Detail.Filed', {
          system: systemName,
          category: categoryPath,
        })
      : systemName || categoryPath
  );
  const flavor = $derived(String(recipe?.flavor ?? ''));
  const redacted = $derived(recipe?.redaction?.redacted === true);
  const ingredientsHidden = $derived(
    redacted && (recipe?.redaction?.hiddenFields ?? []).includes('ingredients')
  );
  // The listing bakes its status once, while the player's own choices re-evaluate craftability, so
  // a baked "available" yields to the live reading: `false` reads as missing materials, and
  // `null` claims nothing, neither readiness nor a shortfall.
  // An iterative recipe's unmet prerequisites outrank a baked "available".
  const listedStatus = $derived.by(() => {
    const baked = String(recipe?.browseStatus ?? '');
    const unmet = recipe?.iterative?.requirements?.unmet?.length > 0;
    return unmet && baked === CRAFTING_BROWSE_STATUS.AVAILABLE
      ? CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET
      : baked;
  });
  const working = $derived(Boolean(recipe?.iterative?.workpiece));
  const unconfirmed = $derived(
    listedStatus === CRAFTING_BROWSE_STATUS.AVAILABLE && !redacted && !busy && canCraft !== true
  );
  const status = $derived(
    unconfirmed && canCraft === false ? CRAFTING_BROWSE_STATUS.MISSING_MATERIALS : listedStatus
  );
  // Pre-craft duration: the recipe's authored time requirement, surfaced read-only so a
  // player can see how long a timed recipe takes before starting the craft.
  // Reuse the manager's compact formatter so both surfaces render durations identically.
  // A fully revealed recipe the listing knows takes no time reads Instantaneous; a hidden or
  // unknown time draws no chip.
  const durationTime = $derived(recipe?.duration ?? null);
  const hasDuration = $derived(
    !!durationTime &&
      typeof durationTime === 'object' &&
      TIME_UNITS.some((unit) => Number(durationTime[unit] || 0) > 0)
  );
  const durationLabel = $derived(hasDuration ? formatTimeRequirementCompact(durationTime) : '');
  const instant = $derived(!hasDuration && recipe?.instant === true);
  const learned = $derived(
    redacted ? null : learnedAgo({ learnedAtWorld: summary?.learnedAtWorld, ...(worldClock ?? {}) })
  );
  const isMultiStep = $derived(
    recipe?.modeToken === 'simple' && Array.isArray(recipe?.steps) && recipe.steps.length > 1
  );
  const durationTitle = $derived(
    localize(
      isMultiStep
        ? 'FABRICATE.App.Crafting.Detail.TotalDuration'
        : 'FABRICATE.App.Crafting.Detail.Duration'
    )
  );
  const descriptor = $derived(craftingRecipeStatus(status));
  // Danger tone === the player cannot craft this (missing materials, or a check that refuses
  // this character). Gate on the tone so the presentation map stays the single source of
  // truth, mirroring the RecipeListRow treatment.
  const uncraftable = $derived(descriptor.tone === 'danger' && !working);
  const statusLabel = $derived(localize(descriptor.labelKey));
  // A shortfall the listing baked carries its gap; one only the live reading found has none.
  const gap = $derived(status === listedStatus ? (summary?.requirementGap ?? null) : null);
  // The chip reads as the library row does: its words, tone and glyph from the same status and gap.
  const rowFacts = $derived({
    browseStatus: status,
    requirementGap: gap,
    redaction: recipe?.redaction,
  });
  const rowLabel = $derived(craftingRowStatusLabel(rowFacts));
  const rowStatus = $derived(craftingRowStatus(rowFacts));
  const chipLabel = $derived(localize(rowLabel.key, rowLabel.data));
  const shortfall = $derived(
    !redacted && !working && status === CRAFTING_BROWSE_STATUS.MISSING_MATERIALS
  );
  const notice = $derived(
    shortfall ? shortfallNotice({ kind: rowStatus.kind, gap, craftability, localize }) : null
  );
  // An unmet Character Prerequisite is stated once, by the iterative body beneath.
  const blockingReasons = $derived.by(() => {
    if (working || status === CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET) return [];
    if (notice?.title) return [localize(notice.title.key, notice.title.data)];
    if (status !== listedStatus) return [localize(BROWSE_BLOCKING_REASON_KEYS[status])];
    return Array.isArray(recipe?.blockingReasons) ? recipe.blockingReasons : [];
  });
  // An authority refusal blocks the craft whatever the recipe's own browse status says, so it
  // drops the status chip. The recipe's own blocker leads the callout, because it is the one the
  // player can act on, and the refusal states its consequence because the primary stays enabled:
  // availability is a cache, and a stale `false` must not disable the pane's only way forward.
  // While `busy`, the claim refusing a start is this very craft's own.
  const refusal = $derived(working || busy ? '' : String(authorityRefusal ?? '').trim());
  const refusalLine = $derived(
    refusal ? `${refusal} ${localize('FABRICATE.App.Crafting.Blocking.AuthorityRefused')}` : ''
  );
  const shortfallDetail = $derived(
    notice?.detail ? localize(notice.detail.key, notice.detail.data) : ''
  );
  const calloutReasons = $derived(
    [...blockingReasons, shortfallDetail, working ? '' : choiceReason, refusalLine].filter(Boolean)
  );
  // Only the status chip can say why the recipe cannot be crafted; where it is withheld the tile
  // carries the mark instead.
  const marked = $derived(uncraftable && Boolean(refusal || unconfirmed));
  // A queued recipe's Add reads "On your list" and opens the list, on the same button.
  const shop = $derived(
    inShoppingList
      ? {
          label: localize('FABRICATE.App.Crafting.Detail.OnList'),
          icon: 'fas fa-check',
          onClick: () => onOpenShoppingList?.(),
        }
      : {
          label: localize('FABRICATE.App.Crafting.Shopping.AddToList'),
          icon: 'fas fa-cart-plus',
          onClick: () => onAddToShoppingList?.(id),
        }
  );
  // While a shortfall is stated, Add to shopping list moves into its notice, or is not offered.
  const shortfallAction = $derived(notice?.offersAdd && onAddToShoppingList ? shop : null);
  // A shortfall the listing baked reads in its row kind; `Notice` has no muted tone, so the muted
  // kind reads as information. Any other callout keeps the danger or warning reading.
  const kinded = $derived(Boolean(notice && gap));
  const noticeTone = $derived.by(() => {
    if (kinded) return rowStatus.tone === 'neutral' ? 'info' : rowStatus.tone;
    return uncraftable ? 'danger' : 'warning';
  });
  // The chip's words while it is drawn, else the tile mark's; a chosen short band frame says its own.
  // A teaser states only its own status wording.
  const craftReason = $derived(
    craftUnavailable
      ? choiceReason || (!redacted && (refusal || unconfirmed) ? statusLabel : chipLabel)
      : ''
  );
  // The collections holding the recipe name the button: one by its name, more by how many.
  const holding = $derived(collectionsHolding(saver?.list, id));
  const saveLabel = $derived(
    holding.length === 1
      ? holding[0].name
      : holding.length > 1
        ? localize('FABRICATE.App.Crafting.Collections.InCount', { count: holding.length })
        : localize('FABRICATE.App.Crafting.Collections.AddToCollection')
  );
  const primaryLabel = $derived(
    busy && craftLabel ? localize('FABRICATE.App.Crafting.Button.Crafting') : craftLabel
  );
</script>

<header class="crafting-detail-header" data-recipe-header>
  <PlayerDetailHeader
    {name}
    {...resolveCraftingArt(recipe?.img)}
    artDimmed={marked}
    {primaryLabel}
    primaryIcon={primaryIcon || (busy ? 'fas fa-spinner fa-spin' : 'fas fa-hammer')}
    primaryBusy={busy}
    primaryProps={primaryHook
      ? { [primaryHook]: '' }
      : {
          'data-crafting-craft': '',
          'data-crafting-craft-disabled': String(busy || craftUnavailable),
          ...(craftUnavailable
            ? { unavailable: true, description: craftReason, tooltip: craftReason }
            : {}),
        }}
    onclick={(event) =>
      primaryHook ? onCraft?.() : withRollPromptOrigin(event, () => onCraft?.())}
  >
    {#snippet tileOverlay()}
      {#if marked}
        <span class="crafting-detail-thumb-scrim" aria-hidden="true"></span>
        <span class="crafting-detail-pip">
          <Chip
            iconOnly
            emphasis="solid"
            tone="danger"
            icon={descriptor.icon}
            data-crafting-status={status}
            ariaLabel={statusLabel}
            title={statusLabel}
          />
        </span>
      {/if}
    {/snippet}
    {#snippet chips()}
      <!-- Where a recipe is filed is not withheld, as its row shows it. The duration reveals its
           timing, so a redacted teaser shows none. -->
      {#if filed}
        <Chip density="list" truncate title={filed} data-recipe-filed="">{filed}</Chip>
      {/if}
      {#if !redacted && (hasDuration || instant)}
        <Chip
          density="list"
          icon="fas fa-clock"
          title={durationTitle}
          data-recipe-duration=""
          data-recipe-duration-kind={hasDuration ? (isMultiStep ? 'total' : 'recipe') : 'instant'}
        >
          {#if hasDuration}
            <span class="visually-hidden">{durationTitle}:</span>
            {durationLabel}
          {:else}
            {localize('FABRICATE.App.Crafting.Detail.Instantaneous')}
          {/if}
        </Chip>
      {/if}
      {#if learned}
        <Chip density="list" tone="accent" data-recipe-learned="">
          {localize(learned.key, learned.data)}
        </Chip>
      {/if}
      {#if !working && !refusal && !unconfirmed}
        <Chip
          density="list"
          truncate
          tone={statusChipTone(rowStatus.tone)}
          icon={rowStatus.icon}
          data-crafting-status={status}
          data-status-kind={rowStatus.kind}
          title={chipLabel}>{chipLabel}</Chip
        >
      {/if}
    {/snippet}
  </PlayerDetailHeader>
  {#if redacted && !ingredientsHidden}
    <p class="crafting-detail-teaser" data-recipe-teaser>
      <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
      {localize('FABRICATE.App.Crafting.Blocking.Discovery')}
    </p>
  {/if}
</header>

<div class="crafting-detail-body" data-crafting-detail-scroll>
  {#if flavor}
    <p class="crafting-detail-flavor">{flavor}</p>
  {/if}

  <div class="crafting-detail-actions" data-recipe-actions>
    <Button
      size="28"
      icon="fas fa-star"
      pressed={favourite}
      unavailable={favouriteLocked}
      description={favouriteLocked
        ? localize('FABRICATE.App.Crafting.Browser.FavouriteNotOwner')
        : ''}
      data-recipe-favourite=""
      onclick={() => onToggleFavourite?.(id)}
    >
      {localize('FABRICATE.App.Crafting.Detail.Favourite')}
    </Button>
    {#if saver && !redacted}
      <SaveToCollection
        {saver}
        ids={[id]}
        label={saveLabel}
        data-recipe-save=""
        data-recipe-saved={String(holding.length > 0)}
      />
    {/if}
    {#if !redacted && !shortfall && onAddToShoppingList}
      <Button
        size="28"
        icon={shop.icon}
        data-recipe-add-to-list=""
        data-recipe-on-list={String(inShoppingList)}
        onclick={shop.onClick}
      >
        {shop.label}
      </Button>
    {/if}
  </div>

  {#if redacted}
    {#if ingredientsHidden}
      <Callout
        tone="info"
        title={localize('FABRICATE.App.Crafting.Slots.NotDiscoveredTitle')}
        text={localize('FABRICATE.App.Crafting.Slots.NotDiscoveredNote')}
        data-recipe-undiscovered-note=""
      />
    {/if}
  {:else}
    {#if calloutReasons.length > 0}
      <!-- The shared `Notice`, non-blocking. This well is a `role="status"` region, and `Notice`
           is the only primitive that can carry it: `Callout` emits `role="note"` or nothing and
           cannot express a live status region. Non-blocking keeps the role — and with it the
           polite live region, since `role="status"` carries an implicit `aria-live="polite"`
           and `aria-atomic="true"`. The tone switches between `--fab-warning-*` and
           `--fab-danger-*` on the `uncraftable` reading, unless a baked shortfall gives its kind.

           There is no `<ul>`: `Notice` takes `title` and `detail` as strings and has no children
           slot, so a bulleted list of N reasons has nowhere to go.
           `CraftingListingBuilder._blockingReasons` returns `key ? [this.localize(key)] : []` —
           at most one reason, for every browse status there is. The first reason is the title
           and any further one lands in `detail` rather than being dropped, which keeps a
           second reason visible instead of silent. -->
      <Notice
        tone={noticeTone}
        icon={kinded ? rowStatus.icon : 'fas fa-triangle-exclamation'}
        title={calloutReasons[0]}
        detail={calloutReasons.slice(1).join(' ')}
        action={shortfallAction}
        data-recipe-blocking=""
        data-recipe-authority-blocked={refusal ? 'true' : undefined}
      />
    {/if}
  {/if}
  {@render children?.()}
</div>

<style>
  .crafting-detail-header {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    padding-bottom: var(--fab-space-3);
    border-bottom: 1px solid var(--fab-border);
  }

  /* The details scroll here, so a short window keeps its room for them; the header above, with the
     Craft primary, stays fixed. */
  .crafting-detail-body {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-height: 0;
    overflow-y: auto;
    padding-right: var(--fab-space-2xs);
  }

  .crafting-detail-body > :global(*) {
    flex: none;
  }

  /* Flat error wash over the dimmed tile, at the tile's own radius. */
  .crafting-detail-thumb-scrim {
    position: absolute;
    inset: 0;
    border-radius: 9px;
    background: var(--fab-danger-soft);
    pointer-events: none;
  }

  /* Position only: the status icon is the shared icon-only chip, centred on the tile. */
  .crafting-detail-pip {
    position: absolute;
    top: 50%;
    left: 50%;
    display: inline-flex;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .crafting-detail-flavor {
    margin: 0;
    font-size: 13px;
    color: var(--fab-text);
  }

  .crafting-detail-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }

  .crafting-detail-teaser {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin: 0;
    padding: var(--fab-space-3);
    border: 1px dashed var(--fab-border);
    border-radius: 9px;
    font-size: 13px;
    font-style: italic;
    color: var(--fab-text-muted);
  }
</style>
