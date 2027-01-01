<!-- Svelte 5 runes mode -->
<!--
  CraftingFilters is the recipe filters the left column carries under its pages: the favourites and
  craftable toggles, and the category and crafting-system selects. It is prop-driven, so the store
  state is threaded in by CraftingView.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `favouritesOnly`, `craftableOnly` | boolean | `false` | the toggles' pressed state |
  | `systemFilter`, `categoryFilter` | id or `null` | `null` | the chosen value; `null` is unfiltered |
  | `systems`, `categories` | `{id, name, ...}[]` | `[]` | the options; a select is drawn only when it has some |

  Callbacks:
  - `onToggleFavourites()`, `onToggleCraftable()` — a toggle was pressed.
  - `onSystemChange(id|null)`, `onCategoryChange(id|null)` — the unfiltered choice hands back `null`.
-->
<script>
  import { CATEGORY_PATH_SEPARATOR } from '../../../model/categoryTreeOptions.js';
  import { localize } from '../../util/foundryBridge.js';
  import Select from '../../components/Select.svelte';

  let {
    favouritesOnly = false,
    craftableOnly = false,
    systemFilter = null,
    systems = [],
    categoryFilter = null,
    categories = [],
    onToggleFavourites = null,
    onToggleCraftable = null,
    onSystemChange = null,
    onCategoryChange = null,
  } = $props();

  // Caption ids per instance, so two filter sets on one screen never point at each other's caption.
  const instanceId = $props.id();
  const categoryCaptionId = `${instanceId}-category-filter`;
  const systemCaptionId = `${instanceId}-system-filter`;

  // The trigger spans the column and its panel resolves from the trigger, so the ceiling only has
  // to sit above the widest reachable trigger; the overlay host bounds it again.
  const FILTER_PANEL_MAX_WIDTH = 1024;

  const categoryOptions = $derived([
    { value: '', label: localize('FABRICATE.App.Crafting.Browser.AllCategories') },
    // A child is indented in the open list and reads `Parent › Child` while chosen.
    ...categories.map((category) => ({
      value: category.id,
      label: category.name,
      level: category.level,
      valueLabel: category.parentName
        ? `${category.parentName}${CATEGORY_PATH_SEPARATOR}${category.name}`
        : undefined,
    })),
  ]);
  const systemOptions = $derived([
    { value: '', label: localize('FABRICATE.App.Crafting.Browser.AllSystems') },
    ...systems.map((system) => ({ value: system.id, label: system.name })),
  ]);

  // The sentinel row hands back `''`, which the store reads as unfiltered (`null`).
  const chooseSystem = (next) => onSystemChange?.(next === '' ? null : next);
  const chooseCategory = (next) => onCategoryChange?.(next === '' ? null : next);
</script>

<div class="crafting-browser-filters" data-crafting-filters>
  <div class="crafting-browser-filter-toggles">
    <button
      type="button"
      class="crafting-browser-toggle"
      class:is-active={favouritesOnly}
      data-filter="favourites"
      data-keyboard-focus="true"
      aria-pressed={favouritesOnly}
      onclick={() => onToggleFavourites?.()}
    >
      <i class="fas fa-star" aria-hidden="true"></i>
      <span>{localize('FABRICATE.App.Crafting.Browser.FavouritesOnly')}</span>
    </button>
    <button
      type="button"
      class="crafting-browser-toggle"
      class:is-active={craftableOnly}
      data-filter="craftable"
      data-keyboard-focus="true"
      aria-pressed={craftableOnly}
      onclick={() => onToggleCraftable?.()}
    >
      <i class="fas fa-hammer" aria-hidden="true"></i>
      <span>{localize('FABRICATE.App.Crafting.Browser.CraftableOnly')}</span>
    </button>
  </div>
  {#if categories.length > 0}
    <!-- A span, not a label: a label would forward a caption click into the select's trigger,
         which toggles a portaled panel that dismisses on mousedown, so the caption could never
         close it. The trigger is named by the caption through `aria-labelledby`. -->
    <span class="crafting-browser-filter-category">
      <span class="crafting-browser-filter-label" id={categoryCaptionId}
        >{localize('FABRICATE.App.Crafting.Browser.CategoryFilterLabel')}</span
      >
      <Select
        size="inline"
        value={categoryFilter ?? ''}
        options={categoryOptions}
        ariaLabelledBy={categoryCaptionId}
        maxWidth={FILTER_PANEL_MAX_WIDTH}
        triggerProps={{ 'data-crafting-category-filter': '' }}
        onChange={chooseCategory}
      />
    </span>
  {/if}
  {#if systems.length > 0}
    <span class="crafting-browser-filter-system">
      <span class="crafting-browser-filter-label" id={systemCaptionId}
        >{localize('FABRICATE.App.Crafting.Browser.SystemFilterLabel')}</span
      >
      <Select
        size="inline"
        value={systemFilter ?? ''}
        options={systemOptions}
        ariaLabelledBy={systemCaptionId}
        maxWidth={FILTER_PANEL_MAX_WIDTH}
        triggerProps={{ 'data-crafting-system-filter': '' }}
        onChange={chooseSystem}
      />
    </span>
  {/if}
</div>

<style>
  .crafting-browser-filters {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .crafting-browser-filter-toggles {
    display: flex;
    gap: var(--fab-space-2);
  }

  .crafting-browser-toggle {
    flex: 1 1 0;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--fab-space-chip);
    min-height: 30px;
    padding: var(--fab-space-1) var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 7px;
    background: var(--fab-surface-soft);
    color: var(--fab-text-muted);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }

  .crafting-browser-toggle:hover {
    background: var(--fab-surface-raised);
    color: var(--fab-text);
  }

  .crafting-browser-toggle:focus-visible {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  .crafting-browser-toggle.is-active {
    border-color: var(--fab-accent-border);
    background: var(--fab-surface-active);
    color: var(--fab-text);
  }

  .crafting-browser-filter-system,
  .crafting-browser-filter-category {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .crafting-browser-filter-label {
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  /* A `<button>` trigger hugs its value, so it spans the column and keeps `--fab-surface`
     rather than the rung's fill. Ancestor-qualified, so no other select is reached. */
  .crafting-browser-filter-category :global(.fabricate-select-trigger),
  .crafting-browser-filter-system :global(.fabricate-select-trigger) {
    width: 100%;
    background: var(--fab-surface);
  }
</style>
