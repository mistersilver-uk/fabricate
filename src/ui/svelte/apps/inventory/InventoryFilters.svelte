<!-- Svelte 5 runes mode -->
<!--
  InventoryFilters is the left-column header: a search box, the kind filter
  (All / Components / Essences / Tools / Books & Scrolls — this fixed order, each
  with an icon and a live count), and a sort select (Name / Quantity / Type).
  Prop-driven so it stays presentational; callbacks route back to the inventory
  store.

  The kind filter is the shared `SegmentedControl`, drawn as a pill run in the soft-accent
  family. It is one radiogroup, which is the semantics a one-of-N choice has; see the markup
  below for the two props that set its construction and its paint.

  The sort control is the shared `Select`, so the list it opens is the app's own rather than
  the operating system's, and the search is the shared `SearchField`.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import { localizeOr } from '../../util/localizeOr.js';
  import SearchField from '../../components/SearchField.svelte';
  import Select from '../../components/Select.svelte';
  import SegmentedControl from '../../components/SegmentedControl.svelte';

  let {
    search = '',
    filter = 'all',
    sort = 'name',
    counts = {},
    onSearch = null,
    onFilter = null,
    onSort = null,
  } = $props();

  // The fixed kind order, as `SegmentedControl` takes it: `value` rather than `id`, and a
  // WHOLE Font Awesome class rather than the bare glyph name, because the primitive renders
  // `class={option.icon}` verbatim where the hand-rolled markup composed `fas ${pill.icon}`.
  const PILLS = [
    { value: 'all', labelKey: 'FABRICATE.App.Inventory.Filters.All', icon: 'fas fa-layer-group' },
    {
      value: 'components',
      labelKey: 'FABRICATE.App.Inventory.Filters.Components',
      icon: 'fas fa-cube',
    },
    {
      value: 'essences',
      labelKey: 'FABRICATE.App.Inventory.Filters.Essences',
      icon: 'fas fa-droplet',
    },
    {
      value: 'tools',
      labelKey: 'FABRICATE.App.Inventory.Filters.Tools',
      icon: 'fas fa-screwdriver-wrench',
    },
    {
      value: 'recipeItems',
      labelKey: 'FABRICATE.App.Inventory.Filters.RecipeItems',
      icon: 'fas fa-book',
    },
  ];

  const SORTS = [
    { id: 'name', labelKey: 'FABRICATE.App.Inventory.Filters.SortName' },
    { id: 'quantity', labelKey: 'FABRICATE.App.Inventory.Filters.SortQuantity' },
    { id: 'type', labelKey: 'FABRICATE.App.Inventory.Filters.SortType' },
  ];

  // The live per-kind tally rides the primitive's own `count` slot. It is coerced here rather
  // than in the markup because `SegmentedControl` renders the slot only for a FINITE number, so
  // a missing key has to arrive as 0 rather than as `undefined`.
  const pillOptions = $derived(
    PILLS.map((pill) => ({
      value: pill.value,
      icon: pill.icon,
      label: localizeOr(pill.labelKey),
      count: Number(counts?.[pill.value] ?? 0),
    }))
  );

  // The caption this control is named by, per instance: the inventory header can be rendered
  // twice on one screen by the GM preview, and two triggers must not share one caption id.
  const instanceId = $props.id();
  const sortCaptionId = `${instanceId}-sort`;

  const sortOptions = $derived(
    SORTS.map((option) => ({ value: option.id, label: localize(option.labelKey) }))
  );

  /**
   * The panel's own floor, which is not the trigger's.
   *
   * The rule is stated once in `Select.svelte`'s band docblock: an `inline` caller states a
   * `minWidth` whenever its widest option label needs more than the panel's resolved width less
   * the row's chrome. This site needs one: without it `Quantity` opens the list reading
   * `Quanti…`.
   *
   * The two faces disagree on nothing that matters here, so the figure is the wider: measured in
   * `tests/fixtures/player-select/` under Chromium, the `Quantity` row's label is 44.70px in
   * Arial and 44.36px in Signika, at the panel's fixed 12px rather than the trigger's 11.5px. A
   * ticked row spends 52px on chrome before the label gets any — 2px of panel border, 12px of
   * panel padding, 2px of row border, 16px of row padding, the 12px tick gutter and the 8px row
   * gap — so the panel needs 44.70 + 52 = 96.70px and takes the next whole pixel. The rung's own
   * floor is 96px, which is why one pixel of shortfall was enough to ellipsise the label.
   */
  const SORT_PANEL_MIN_WIDTH = 97;
</script>

<div class="inventory-filters" data-inventory-filters>
  <SearchField
    class="inventory-search"
    value={search}
    onChange={(next) => onSearch?.(next)}
    placeholder={localize('FABRICATE.App.Inventory.Filters.SearchPlaceholder')}
    ariaLabel={localize('FABRICATE.App.Inventory.Filters.SearchLabel')}
    inputProps={{ 'data-inventory-search': '' }}
  />

  <div class="inventory-filters-row">
    <!-- The kind filter is a radiogroup, not five toggles. Choosing a kind is a one-of-N
         choice, and independent `aria-pressed` buttons in a `role="group"` would announce each
         one's state on its own and never say the set is exclusive. `shape="pill"` draws a run
         of separate pills — no track fill, no track edge, radius 999 — and
         `tone="accent-soft"` an unfilled resting tile behind a `--fab-border` hairline against
         a chosen one on `--fab-accent-soft` inside `--fab-accent-border` in `--fab-accent`
         ink.

         `aria-label` is the SearchLabel string, forwarded verbatim, so the radiogroup is announced as the
         search's name. -->
    <SegmentedControl
      options={pillOptions}
      value={filter}
      onChange={(next) => onFilter?.(next)}
      groupName="inventory-filter-kind"
      ariaLabel={localize('FABRICATE.App.Inventory.Filters.SearchLabel')}
      optionDataAttr="data-inventory-pill"
      shape="pill"
      tone="accent-soft"
    />

    <!-- A `<span>` rather than a `<label>`: the control is a `<button>`
         toggling a portaled panel, and a `<label>` forwards a caption click into it, so with the
         list open the caption's own mousedown would dismiss the panel and the forwarded click
         would re-open it. The caption names the trigger through `aria-labelledby`. -->
    <span class="inventory-sort">
      <span class="inventory-sort-label" id={sortCaptionId}
        >{localize('FABRICATE.App.Inventory.Filters.SortLabel')}</span
      >
      <Select
        size="inline"
        value={sort}
        options={sortOptions}
        ariaLabelledBy={sortCaptionId}
        minWidth={SORT_PANEL_MIN_WIDTH}
        triggerProps={{ 'data-inventory-sort': '' }}
        onChange={(next) => onSort?.(next)}
      />
    </span>
  </div>
</div>

<style>
  .inventory-filters {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  /* The field's family basis is a toolbar width, which in this column would be its height. */
  .inventory-filters > :global(.inventory-search) {
    flex: none;
  }

  .inventory-filters-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .inventory-sort {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    flex: 0 0 auto;
  }

  .inventory-sort-label {
    font-size: 11px;
    color: var(--fab-text-muted);
    white-space: nowrap;
  }

  /* A width floor, and why this row can absorb one. Height, corner, fill, type and the focus
     treatment are the `inline` rung's; the one property left to this file is the width, because
     a `<button>` hugs the value it is showing - so choosing Type after Quantity would visibly
     shrink the control and shuffle the pill run beside it. The floor is the measured width of
     the trigger showing the widest of the three `SORTS` labels - `Quantity` - so every value
     renders at one width. Measured in both faces in `tests/fixtures/player-select/` under
     Chromium and floored at the next whole pixel above the wider: 76.83px under the Arial
     fallback the repository's Chromium gates render against, 76.52px under Foundry's own
     Signika, both at the `inline` rung's 11.5px.

     It is not the panel's floor, and the two are 20px apart: see `SORT_PANEL_MIN_WIDTH` above
     for the 97px the open list needs, which is the same label read at the panel's 12px behind
     52px of row chrome. Widening the trigger to cover the panel would be the wrong knob twice
     over - it would move the closed control to fix an open one.

     The row is `flex-wrap: wrap` with `justify-content: space-between`, which is what makes an
     over-sized floor wrap the pill run rather than widen the control - so the figure is the
     measured widest value and not a round number above it. Ancestor-qualified, because a leading
     bare `:global()` would reach every trigger in the document. */
  .inventory-sort :global(.fabricate-select-trigger) {
    min-width: 77px;
  }
</style>
