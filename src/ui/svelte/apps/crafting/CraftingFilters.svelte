<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the crafting view's own filter set, reused by the library column and a scope page's Filters panel, not a primitive for other screens -->
<!--
  CraftingFilters is "Filter recipes" in the left column: the crafting system, Show and Time to
  make, each option with how many recipes choosing it would list, then the category tree, and Clear
  all while anything narrows the list. It is prop-driven, so the store state is threaded in by
  CraftingView.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `systemFilter` | id or `null` | `null` | the chosen system; `null` is unfiltered |
  | `systems` | `{id, name, ...}[]` | `[]` | the options; the select is drawn only when it has some |
  | `categoryTree` | `{ shape, counts, ticked, readinessCounted?, folds?, systemImages? }` or `null` | `null` | `CraftingCategoryTree`'s props; drawn while it has rows |
  | `show`, `timeBands` | ids | `[]` | the ticked Show options and time bands |
  | `counts` | `countFilterOptions`' answer or `null` | `null` | each option's recipe count |
  | `active` | boolean | `false` | whether the search or a filter narrows the list, which offers Clear all |
  | `heading` | localized string | `''` | replaces the title "Filter recipes", as a scope page's panel does |
  | `withShow` | boolean | `true` | whether Show is drawn; a scope page has its own ready tabs |
  | `componentFilter` | `{ store, summaries }` or `null` | `null` | `ComponentFilter`'s props, drawn between Time to make and the categories; a scope page has none |

  Callbacks:
  - `onSystemChange(id|null)` — the unfiltered choice hands back `null`.
  - `onCategoriesChange(ids)`, `onCategoryFold(id, open)` — the tree's `onChange` and `onFold`.
  - `onShowChange(ids)`, `onTimeChange(ids)` — the ticks a press asks for.
  - `onClearAll()` — clears the search and every filter; focus then moves to the Show trigger.
-->
<script>
  import { tick } from 'svelte';
  import { SHOW_OPTIONS, TIME_BANDS } from '../../../model/craftingLibraryFilters.js';
  import { formatList, localize } from '../../util/foundryBridge.js';
  import Button from '../../components/Button.svelte';
  import Select from '../../components/Select.svelte';
  import ComponentFilter from './ComponentFilter.svelte';
  import CraftingCategoryTree from './CraftingCategoryTree.svelte';
  import CraftingFilterPicker from './CraftingFilterPicker.svelte';
  import { timeRunLabels, timeSpanLabel } from './timeBandLabels.js';

  let {
    systemFilter = null,
    systems = [],
    categoryTree = null,
    show = [],
    timeBands = [],
    counts = null,
    active = false,
    heading = '',
    withShow = true,
    componentFilter = null,
    onSystemChange = null,
    onCategoriesChange = null,
    onCategoryFold = null,
    onShowChange = null,
    onTimeChange = null,
    onClearAll = null,
  } = $props();

  // Caption ids per instance, so two filter sets on one screen never point at each other's caption.
  const instanceId = $props.id();
  const headingId = `${instanceId}-heading`;
  const systemCaptionId = `${instanceId}-system-filter`;
  let root = $state(null);

  // The trigger spans the column and its panel resolves from the trigger, so the ceiling only has
  // to sit above the widest reachable trigger; the overlay host bounds it again.
  const FILTER_PANEL_MAX_WIDTH = 1024;
  const ANY_TIME = 'any';
  const SUMMARY_LIST = Object.freeze({ style: 'short', type: 'unit' });

  const SHOW_PRESENTATION = Object.freeze({
    craftable: {
      icon: 'fas fa-circle-check',
      key: 'FABRICATE.App.Crafting.Filters.Show.Craftable',
    },
    almost: { icon: 'fas fa-puzzle-piece', key: 'FABRICATE.App.Crafting.Filters.Show.Almost' },
    favourites: { icon: 'fas fa-star', key: 'FABRICATE.App.Crafting.Filters.Show.Favourites' },
  });

  const countText = (value) => String(value ?? 0);
  const systemOptions = $derived([
    {
      value: '',
      label: localize('FABRICATE.App.Crafting.Browser.AllSystems'),
      badge: countText(counts?.systems?.all),
    },
    ...systems.map((system) => ({
      value: system.id,
      label: system.name,
      badge: countText(counts?.systems?.byId?.[system.id]),
    })),
  ]);
  const showOptions = $derived(
    SHOW_OPTIONS.map((id) => ({
      id,
      label: localize(SHOW_PRESENTATION[id].key),
      icon: SHOW_PRESENTATION[id].icon,
      count: counts?.show?.[id] ?? 0,
    }))
  );
  const showSummary = $derived(
    show.length === 0
      ? localize('FABRICATE.App.Crafting.Filters.Show.Every')
      : formatList(
          showOptions.filter((option) => show.includes(option.id)).map((option) => option.label),
          SUMMARY_LIST
        )
  );
  const timeOptions = $derived([
    {
      id: ANY_TIME,
      label: localize('FABRICATE.App.Crafting.Filters.Time.Any'),
      count: counts?.times?.any ?? 0,
    },
    ...TIME_BANDS.map((band, index) => ({
      id: band.id,
      label: timeSpanLabel(index, index, localize),
      count: counts?.times?.byBand?.[band.id] ?? 0,
    })),
  ]);
  const timeSummary = $derived(
    timeBands.length === 0
      ? localize('FABRICATE.App.Crafting.Filters.Time.Any')
      : formatList(timeRunLabels(timeBands, localize), SUMMARY_LIST)
  );

  // The sentinel row hands back `''`, which the store reads as unfiltered (`null`).
  const chooseSystem = (next) => onSystemChange?.(next === '' ? null : next);
  const toggled = (list, id) =>
    list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
  const toggleTime = (id) => onTimeChange?.(id === ANY_TIME ? [] : toggled(timeBands, id));

  // Clear all leaves with the filters it cleared, so focus lands on the first several-ticks filter.
  async function clearAll() {
    onClearAll?.();
    await tick();
    root?.querySelector('[data-crafting-filter-trigger="show"]')?.focus();
  }
</script>

{#snippet category()}
  {#if categoryTree?.shape}
    <CraftingCategoryTree
      shape={categoryTree.shape}
      counts={categoryTree.counts}
      ticked={categoryTree.ticked}
      systemId={systemFilter}
      readinessCounted={categoryTree.readinessCounted ?? true}
      folds={categoryTree.folds ?? null}
      systemImages={categoryTree.systemImages ?? {}}
      onChange={(ids) => onCategoriesChange?.(ids)}
      onFold={(id, open) => onCategoryFold?.(id, open)}
    />
  {/if}
{/snippet}

<section
  class="crafting-browser-filters"
  data-crafting-filters
  aria-labelledby={headingId}
  bind:this={root}
>
  <div class="crafting-browser-filters-head">
    <h3 class="crafting-browser-filters-title" id={headingId}>
      {heading || localize('FABRICATE.App.Crafting.Filters.Title')}
    </h3>
    {#if active}
      <Button role="ghost" size="24" data-crafting-filters-clear="" onclick={clearAll}>
        {localize('FABRICATE.App.Crafting.Filters.ClearAll')}
      </Button>
    {/if}
  </div>
  {#if systems.length > 0}
    <!-- A span, not a label: a label would forward a caption click into the select's trigger,
         which toggles a portaled panel that dismisses on mousedown, so the caption could never
         close it. The trigger is named by the caption through `aria-labelledby`. -->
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
  {#if withShow}
    <CraftingFilterPicker
      hook="show"
      caption={localize('FABRICATE.App.Crafting.Filters.Show.Label')}
      options={showOptions}
      value={show}
      summary={showSummary}
      clearLabel={localize('FABRICATE.App.Crafting.Filters.Show.Clear')}
      onToggle={(id) => onShowChange?.(toggled(show, id))}
      onClear={() => onShowChange?.([])}
    />
  {/if}
  {#if !withShow}
    {@render category()}
  {/if}
  <CraftingFilterPicker
    hook="time"
    caption={localize('FABRICATE.App.Crafting.Filters.Time.Label')}
    options={timeOptions}
    value={timeBands.length === 0 ? [ANY_TIME] : timeBands}
    summary={timeSummary}
    onToggle={toggleTime}
  />
  {#if componentFilter}
    <ComponentFilter {...componentFilter} />
  {/if}
  {#if withShow}
    {@render category()}
  {/if}
</section>

<style>
  .crafting-browser-filters {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .crafting-browser-filters-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
    min-height: 24px;
  }

  .crafting-browser-filters-title {
    min-width: 0;
    margin: 0;
    border: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--fab-text);
  }

  .crafting-browser-filter-system {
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
  .crafting-browser-filter-system :global(.fabricate-select-trigger) {
    width: 100%;
    background: var(--fab-surface);
  }
</style>
