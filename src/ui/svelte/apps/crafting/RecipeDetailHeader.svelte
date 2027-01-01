<!-- Svelte 5 runes mode -->
<!--
  RecipeDetailHeader is the shared header for every recipe-detail mode: the identity row with the
  pane's one Craft primary and its chips (where the recipe is filed, its time and its status), the
  flavor text, the Favourite and Add to shopping list actions, and the blocking-reasons callout
  (when the recipe is not craftable), which names a shortfall and offers Add to shopping list in
  place of the action row's. For a redaction teaser it shows only the generic identity + a
  discovery hint — never any ingredient/result detail, action or shortfall.

  Props: `recipe`, `authorityRefusal` (the localized refusal, or `''`), `canCraft` (the live
  craftability: `true`, `false`, or `null` when nothing evaluated it), `craftLabel` (the commit
  verb, or `''` when it is unavailable, which renders no primary), `busy`, `onCraft`, and
  `primaryIcon` / `primaryHook` (the primary's glyph and `data-*` hook when it is not the Craft
  verb: a hook names a primary that rolls nothing, so it takes no roll-prompt origin), and
  `choiceReason` (the localized reason a chosen short band frame blocks the craft, or `''`),
  `requirementGap` (the library row's gap tokens, so both word a status alike), `favourite`,
  `favouriteLocked` (the viewer may not change this character's favourites), and
  `onToggleFavourite` / `onAddToShoppingList`, each called with the recipe's id.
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
  import Chip from '../../components/Chip.svelte';
  import Notice from '../../components/Notice.svelte';
  import {
    craftingRecipeStatus,
    craftingRowStatusLabel,
    craftingShortfallLabel,
    shortfallOffersShopping,
  } from '../../util/craftingRecipeStatus.js';
  import {
    BROWSE_BLOCKING_REASON_KEYS,
    CRAFTING_BROWSE_STATUS,
  } from '../../../presenters/craftingBrowseStatus.js';
  import { TIME_UNITS, formatTimeRequirementCompact } from '../../util/localizedRecipeDuration.js';

  let {
    recipe = null,
    authorityRefusal = '',
    canCraft = null,
    craftLabel = '',
    busy = false,
    onCraft = null,
    primaryIcon = '',
    primaryHook = '',
    choiceReason = '',
    requirementGap = null,
    favourite = false,
    favouriteLocked = false,
    onToggleFavourite = null,
    onAddToShoppingList = null,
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
  // A zero/absent duration is an instant craft — the chip is omitted entirely rather than
  // labelled, so an instant recipe shows no misleading time.
  const durationTime = $derived(recipe?.duration ?? null);
  const hasDuration = $derived(
    !!durationTime &&
      typeof durationTime === 'object' &&
      TIME_UNITS.some((unit) => Number(durationTime[unit] || 0) > 0)
  );
  const durationLabel = $derived(hasDuration ? formatTimeRequirementCompact(durationTime) : '');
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
  // The chip words the status as the library row does, from the same baked status and gap.
  const rowLabel = $derived(craftingRowStatusLabel({ browseStatus: status, requirementGap }));
  const chipLabel = $derived(localize(rowLabel.key, rowLabel.data));
  // A shortfall the listing baked is named from its gap; one only the live reading found names
  // nothing the row knows, so it keeps the generic reason.
  const shortfall = $derived(
    !redacted && !working && status === CRAFTING_BROWSE_STATUS.MISSING_MATERIALS
  );
  const gap = $derived(status === listedStatus ? requirementGap : null);
  const shortfallLabel = $derived(shortfall ? craftingShortfallLabel(gap) : null);
  // An unmet Character Prerequisite is stated once, by the iterative body beneath.
  const blockingReasons = $derived.by(() => {
    if (working || status === CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET) return [];
    if (shortfallLabel) return [localize(shortfallLabel.key, shortfallLabel.data)];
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
  const calloutReasons = $derived(
    [...blockingReasons, working ? '' : choiceReason, refusalLine].filter(Boolean)
  );
  const addLabel = $derived(localize('FABRICATE.App.Crafting.Shopping.AddToList'));
  // While a shortfall is stated, Add to shopping list moves into its notice, or is not offered.
  const shortfallAction = $derived(
    shortfall && onAddToShoppingList && shortfallOffersShopping(gap)
      ? { label: addLabel, onClick: () => onAddToShoppingList(id) }
      : null
  );
  const primaryLabel = $derived(
    busy && craftLabel ? localize('FABRICATE.App.Crafting.Button.Crafting') : craftLabel
  );
</script>

<header class="crafting-detail-header" data-recipe-header>
  <PlayerDetailHeader
    {name}
    {...resolveCraftingArt(recipe?.img)}
    artDimmed={uncraftable}
    {primaryLabel}
    primaryIcon={primaryIcon || (busy ? 'fas fa-spinner fa-spin' : 'fas fa-hammer')}
    primaryBusy={busy}
    primaryProps={primaryHook
      ? { [primaryHook]: '' }
      : { 'data-crafting-craft': '', 'data-crafting-craft-disabled': String(busy) }}
    onclick={(event) =>
      primaryHook ? onCraft?.() : withRollPromptOrigin(event, () => onCraft?.())}
  >
    {#snippet tileOverlay()}
      {#if uncraftable}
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
           timing, so a redacted teaser shows none; an instant recipe shows no duration at all. -->
      {#if filed}
        <Chip density="list" truncate title={filed} data-recipe-filed="">{filed}</Chip>
      {/if}
      {#if !redacted && hasDuration}
        <span
          class="crafting-detail-duration-chip"
          data-recipe-duration
          data-recipe-duration-kind={isMultiStep ? 'total' : 'recipe'}
          role="img"
          title={durationTitle}
          aria-label={`${durationTitle}: ${durationLabel}`}
        >
          <i class="fas fa-clock" aria-hidden="true"></i>
          <span>{durationTitle}: {durationLabel}</span>
        </span>
      {/if}
      <!-- An uncraftable recipe also carries its status on the tile's pip, as its row does. -->
      {#if !working && !refusal && !unconfirmed}
        <Chip
          density="list"
          truncate
          tone={statusChipTone(descriptor.tone)}
          icon={uncraftable ? '' : descriptor.icon}
          data-crafting-status={status}
          title={chipLabel}>{chipLabel}</Chip
        >
      {/if}
    {/snippet}
  </PlayerDetailHeader>

  {#if redacted}
    <p class="crafting-detail-teaser" data-recipe-teaser>
      <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
      {localize('FABRICATE.App.Crafting.Blocking.Discovery')}
    </p>
  {:else}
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
      {#if !shortfall && onAddToShoppingList}
        <Button
          size="28"
          icon="fas fa-cart-plus"
          data-recipe-add-to-list=""
          onclick={() => onAddToShoppingList(id)}
        >
          {addLabel}
        </Button>
      {/if}
    </div>

    {#if calloutReasons.length > 0}
      <!-- The shared `Notice`, non-blocking. This well is a `role="status"` region, and `Notice`
           is the only primitive that can carry it: `Callout` emits `role="note"` or nothing and
           cannot express a live status region. Non-blocking keeps the role — and with it the
           polite live region, since `role="status"` carries an implicit `aria-live="polite"`
           and `aria-atomic="true"`. The tone switches between `--fab-warning-*` and
           `--fab-danger-*` on the `uncraftable` reading.

           There is no `<ul>`: `Notice` takes `title` and `detail` as strings and has no children
           slot, so a bulleted list of N reasons has nowhere to go.
           `CraftingListingBuilder._blockingReasons` returns `key ? [this.localize(key)] : []` —
           at most one reason, for every browse status there is. The first reason is the title
           and any further one lands in `detail` rather than being dropped, which keeps a
           second reason visible instead of silent. -->
      <Notice
        tone={uncraftable ? 'danger' : 'warning'}
        icon="fas fa-triangle-exclamation"
        title={calloutReasons[0]}
        detail={calloutReasons.slice(1).join(' ')}
        action={shortfallAction}
        data-recipe-blocking=""
        data-recipe-authority-blocked={refusal ? 'true' : undefined}
      />
    {/if}
  {/if}
</header>

<style>
  .crafting-detail-header {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    padding-bottom: var(--fab-space-3);
    border-bottom: 1px solid var(--fab-border);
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

  /* Duration chip: a sibling of the filed chip in the meta row, distinguished by a
     leading clock icon. Shares the pill shape/border so the metadata reads as one row. */
  .crafting-detail-duration-chip {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
    padding: 1px var(--fab-space-2);
    border-radius: 999px;
    font-size: 11px;
    font-family: var(--fab-font-mono);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    border: 1px solid var(--fab-border);
    background: var(--fab-surface-raised);
    color: var(--fab-text-muted);
  }

  .crafting-detail-duration-chip i {
    font-size: 10px;
    line-height: 1;
  }

  .crafting-detail-flavor {
    margin: 0;
    font-size: 13px;
    color: var(--fab-text-muted);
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
