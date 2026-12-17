<!--
  `SearchablePopover`'s portaled panel and nothing else: the `role="dialog"` box `anchoredPopover`
  positions, the shared header, the query row, the `role="listbox"` with its groups and rows, and
  the empty note. An internal part with one caller — it adds no vocabulary name and carries the
  `<SearchPopover>` entry that specifies its parent, whose docblock owns the public prop table.

  Invariants that moved with the markup:
  - `fabricate-picker-popover` is the primitive's second namespace root, written here because the
    panel escapes the trigger's subtree.
  - THE PANEL'S CHROME MUST NOT TAKE FOCUS: `role="dialog" tabindex="-1"` plus the `mousedown`
    guard, which excepts the query field and the LIST, because a scrollbar drag arrives with the
    scrolling element as its target.
  - Three cells cross the boundary, each named for what it holds: `popover` is the dialog element,
    read by the parent's dismissal `additionalNodes` and its active-option scroll effect; `search`
    is the query field element, two-way because the parent's `inlineSearchTrigger` branch writes the
    same cell; `query` is the query value. `optionsList` is private — every reader of it moved here.
  - The compact presentation's rules root on this panel, so they live in this file's scoped block.
  - The parent computes the one `status`: an error renders an alert and a wait with no
    row a loading line, either replacing the list, while a refinement keeps the rows under
    `aria-busy`. The header, query row and footer stay, so a footer commit is reachable in every
    state, and the polite live region is mounted for the panel's whole life, changing only its text.
-->
<script>
  import { anchoredPopover } from '../actions/anchoredPopover.js';
  import { activeOptionId, panelTabExit, squareTileName } from '../util/listboxNavigation.js';
  import { pickerCopy } from '../util/pickerOptionModel.js';
  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import EmptyState from './EmptyState.svelte';
  import SearchablePopoverFooterOffer from './SearchablePopoverFooterOffer.svelte';

  let {
    popoverClass = '',
    compactOptionRows = false,
    panelLabel = '',
    panelLabelledBy = '',
    anchor = null,
    popoverLayout,
    horizontalAlign = 'left',
    minWidth = 240,
    maxWidth = 340,
    maxHeight = 0,
    bounds = undefined,
    ignoreScrollWithin = false,
    measureListMetrics = undefined,
    measureContentWidth = undefined,
    popoverTitle = '',
    showFilteredCount = false,
    filteredCount = '',
    showSearch = true,
    inlineSearchTrigger = false,
    searchClass = '',
    searchProps = {},
    filteredOptions = [],
    totalCount = 0,
    status = null,
    groupedOptions = [],
    isGrouped = false,
    renderedOptions = [],
    listId = '',
    listClass = '',
    multiple = false,
    as = 'list',
    isGrid = false,
    gridColumns = 1,
    squareTiles = false,
    optionClass = '',
    option: optionContent = undefined,
    instanceId = '',
    activeIndex = -1,
    emptyMessage = '',
    emptyBody = '',
    header = undefined,
    footer = undefined,
    keyHints = false,
    copy = pickerCopy(),
    footerAction = null,
    chooseOption,
    optionIsSelected,
    close,
    popover = $bindable(null),
    search = $bindable(null),
    query = $bindable(''),
  } = $props();

  let optionsList = $state(null);

  const FOCUSABLE_PANEL_CHROME = 'input, button, textarea, select, [href]';

  function stop(event) {
    event.stopPropagation();
  }

  function keepFocusOnHolder(event) {
    if (!event.target?.closest?.(FOCUSABLE_PANEL_CHROME)) event.preventDefault();
  }

  const focusSearch = () => search?.focus();
  const plainAction = $derived(footerAction && !footerAction.offer && footerAction);
  const squareTileList = $derived(isGrid && squareTiles);
  const dialogNameAttribute = $derived(panelLabelledBy ? undefined : panelLabel || undefined);
  const dialogNamedBy = $derived(panelLabelledBy || undefined);

  // The hints follow the cursor's real key map, so a one-column grid is hinted as a list.
  const keyHintText = $derived(copy(gridColumns > 1 ? 'gridHints' : 'listHints'));
</script>

<div
  bind:this={popover}
  class={`fabricate-picker-popover manager-travel-popover ${popoverClass} ${compactOptionRows ? 'is-compact-option-rows' : ''}`}
  role="dialog"
  tabindex="-1"
  data-keyboard-focus="true"
  aria-label={dialogNameAttribute}
  aria-labelledby={dialogNamedBy}
  use:anchoredPopover={{
    component: 'SearchablePopover',
    trigger: anchor,
    layout: popoverLayout,
    layoutOptions: () => ({
      horizontalAlign,
      minWidth,
      maxWidth,
      ...(measureContentWidth?.({ popover }) ?? {}),
      ...(measureListMetrics?.({
        popover,
        list: optionsList,
        search,
      }) ?? {}),
    }),
    maxHeightCap: maxHeight,
    bounds,
    targets: measureListMetrics ? { list: optionsList } : undefined,
    ignoreScrollWithin,
  }}
  onclick={stop}
  onmousedown={keepFocusOnHolder}
  onkeydown={(event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      stop(event);
      close();
      return;
    }
    const exit = panelTabExit(event, popover);
    if (exit === 'back') event.preventDefault();
    if (exit) close({ moveOn: exit === 'forward' });
  }}
>
  {#snippet optionRow(option, index)}
    <button
      {...option.data}
      type="button"
      class={`manager-travel-option ${optionClass} ${option.class || ''}`}
      role="option"
      id={activeOptionId(instanceId, index)}
      tabindex="-1"
      data-keyboard-focus="true"
      aria-selected={optionIsSelected(option)}
      aria-disabled={option.disabled ? 'true' : undefined}
      data-active-option={index === activeIndex ? 'true' : undefined}
      data-recipe-add={option.addMarker || undefined}
      data-popover-option={option.dataId || undefined}
      title={squareTileList ? squareTileName(option) : option.label}
      aria-label={squareTileList ? squareTileName(option) : undefined}
      onclick={() => chooseOption(option)}
      onmousedown={(event) => event.preventDefault()}
    >
      {#if optionContent}
        {@render optionContent(option)}
      {:else}
        {#if option.img}
          <span class="manager-travel-portrait" aria-hidden="true"
            ><img src={option.img} alt="" /></span
          >
        {:else if option.icon}
          <i class={option.icon} aria-hidden="true"></i>
        {/if}
        {#if !squareTileList}
          {#if option.meta}
            <span class="manager-travel-option-lines">
              <span class="manager-travel-option-name">{option.label}</span>
              <span class="manager-travel-option-meta">{option.meta}</span>
            </span>
          {:else}
            <span class="manager-travel-option-name">{option.label}</span>
          {/if}
          {#if option.trailing}<Chip
              class="manager-travel-option-trailing"
              tone={option.trailingChip?.tone ?? 'disabled'}
              mono={option.trailingChip?.mono === true}>{option.trailing}</Chip
            >{/if}
          {#if option.trailingIcon}<i
              class={`manager-travel-option-marker ${option.trailingIcon}`}
              aria-hidden="true"
            ></i>{/if}
          {#if option.disabled && option.disabledReason}<Chip
              tone="disabled"
              data-popover-option-reason="">{option.disabledReason}</Chip
            >{/if}
        {/if}
      {/if}
    </button>
  {/snippet}

  {#if popoverTitle || showFilteredCount}
    <div class="manager-travel-popover-header" data-popover-header>
      {#if popoverTitle}
        <span class="manager-travel-popover-title">{popoverTitle}</span>
      {/if}
      {#if showFilteredCount}
        <span
          class="manager-travel-popover-count"
          data-popover-filtered-count
          role="status"
          aria-live="polite">{status?.replacesList ? '' : filteredCount}</span
        >
      {/if}
    </div>
  {/if}

  {#if showSearch && !inlineSearchTrigger}
    <div
      class={`manager-travel-popover-search ${searchClass}`}
      class:is-compact={compactOptionRows}
    >
      {#if compactOptionRows}<i class="fas fa-magnifying-glass" aria-hidden="true"></i>{/if}
      <input bind:this={search} bind:value={query} {...searchProps} />
    </div>
  {/if}

  {#if header}{@render header(filteredOptions.length, totalCount)}{/if}

  {#if status?.replacesList}
    <div
      class="manager-travel-popover-empty"
      role={status.kind === 'error' ? 'alert' : undefined}
      data-popover-status={status.kind}
    >
      <EmptyState note title={status.text} />
    </div>
  {:else if filteredOptions.length > 0}
    <div
      bind:this={optionsList}
      class={`manager-travel-popover-options ${listClass}`}
      role="listbox"
      tabindex="-1"
      data-keyboard-focus="true"
      data-popover-list=""
      id={listId}
      aria-label={dialogNameAttribute}
      aria-labelledby={dialogNamedBy}
      aria-multiselectable={multiple ? 'true' : undefined}
      aria-busy={status?.kind === 'refining' ? 'true' : undefined}
      data-picker-as={as}
      data-picker-columns={isGrid ? String(gridColumns) : undefined}
      data-picker-tiles={squareTileList ? 'square' : undefined}
    >
      {#if isGrouped}
        {#each groupedOptions as bucket (bucket.id)}
          <div
            class="manager-travel-popover-group"
            role="group"
            aria-label={bucket.label || undefined}
            data-popover-group={bucket.id}
          >
            {#if bucket.label}
              <p class="manager-travel-popover-group-label" aria-hidden="true">
                {bucket.label}
              </p>
            {/if}
            {#each bucket.options as option, index (option.id)}
              {@render optionRow(option, bucket.offset + index)}
            {/each}
          </div>
        {/each}
      {:else}
        {#each renderedOptions as option, index (option.id)}
          {@render optionRow(option, index)}
        {/each}
      {/if}
    </div>
  {:else}
    <div class="manager-travel-popover-empty" role="status" aria-live="polite">
      <EmptyState note title={emptyMessage} hint={emptyBody || undefined} />
    </div>
  {/if}

  {#if footerAction?.offer}
    <SearchablePopoverFooterOffer action={footerAction} {query} {close} {focusSearch} />
  {/if}

  {#if footer}{@render footer({ close, failed: status?.kind === 'error', query, focusSearch })}{/if}

  {#if keyHints || plainAction}
    <div class="fabricate-picker-key-hints" data-popover-key-hints>
      {#if keyHints}<span class="fabricate-picker-key-hints-text" aria-hidden="true"
          >{keyHintText}</span
        >{/if}
      {#if plainAction}<Button
          role="ghost"
          size="28"
          class="fabricate-picker-footer-action"
          onclick={() => plainAction.onActivate?.({ close })}>{plainAction.label}</Button
        >{/if}
    </div>
  {/if}

  <span class="visually-hidden" aria-live="polite" data-popover-live
    >{status?.kind === 'loading' ? status.text : ''}</span
  >
</div>

<style>
  .manager-travel-popover-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
    padding: var(--fab-space-1) var(--fab-space-2) var(--fab-space-chip);
  }

  .manager-travel-popover-title {
    min-width: 0;
    color: var(--fab-text-subtle);
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.1em;
    overflow: hidden;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .manager-travel-popover-count {
    flex: 0 0 auto;
    margin-left: auto;
    color: var(--fab-text-subtle);
    font-family: var(--fab-font-mono);
    font-size: 9px;
    font-weight: 500;
  }

  .manager-travel-option :global(.manager-travel-option-trailing) {
    flex: 0 0 auto;
    white-space: nowrap;
  }

  .manager-travel-option > i:not(.manager-travel-option-marker) {
    flex: 0 0 auto;
  }

  .manager-travel-popover.is-compact-option-rows {
    padding: var(--fab-space-1);
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-popover-header {
    flex: 0 0 auto;
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-option[aria-selected='true'] {
    border-color: var(--fab-accent-border);
    background: var(--fab-surface-active);
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-option:hover {
    border-color: var(--fab-border-strong);
    background: var(--fab-surface-raised);
  }

  .manager-travel-popover.is-compact-option-rows
    .manager-travel-option[aria-selected='true']:hover {
    border-color: var(--fab-accent-border);
    background: var(--fab-surface-active);
  }

  .manager-travel-popover
    [aria-multiselectable='true']
    .manager-travel-option[aria-selected='true'],
  .manager-travel-popover
    [aria-multiselectable='true']
    .manager-travel-option[aria-selected='true']:hover {
    border-color: var(--fab-accent-border);
    background: var(--fab-surface-active);
  }

  .manager-travel-popover-search.is-compact {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
    box-sizing: border-box;
    height: 30px;
    margin: var(--fab-space-2xs) var(--fab-space-2) var(--fab-space-chip);
    padding: 0 var(--fab-space-2);
    border: 1px solid var(--fab-accent-border);
    border-bottom: 1px solid var(--fab-accent-border);
    border-radius: 7px;
    background: var(--fab-bg-0);
  }

  .manager-travel-popover-search.is-compact > i {
    flex: 0 0 auto;
    color: var(--fab-text-subtle);
    font-size: 9px;
  }

  .manager-travel-popover-search.is-compact input {
    flex: 1;
    align-self: stretch;
    min-width: 0;
    min-height: 0;
    height: auto;
    padding: 0;
    border: 0;
    border-radius: 0;
    color: var(--fab-text);
    background: transparent;
    font-size: 11.5px;
    font-weight: 500;
  }

  .manager-travel-popover-search.is-compact:focus-within {
    border-color: var(--fab-accent);
    box-shadow: inset 0 0 0 1px var(--fab-accent);
  }

  .manager-travel-popover-search.is-compact input:focus-visible {
    outline: none;
    border-color: transparent;
    box-shadow: none;
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-popover-options {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
    padding: var(--fab-space-2) 0 var(--fab-space-2) var(--fab-space-2);
    scrollbar-gutter: stable;
    scrollbar-width: thin;
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-option {
    min-height: 38px;
    padding: var(--fab-space-2);
    gap: var(--fab-space-chip);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-3);
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-portrait {
    width: 24px;
    height: 24px;
    border-radius: 6px;
  }

  .manager-travel-popover.is-compact-option-rows
    .manager-travel-option
    > i:not(.manager-travel-option-marker) {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 6px;
    color: var(--fab-text-muted);
    background: var(--fab-surface-raised);
    font-size: 11px;
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-option {
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 11.5px;
    font-weight: 500;
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-option-name {
    font-size: 11.5px;
    font-weight: 500;
  }

  .manager-travel-popover.is-compact-option-rows .manager-travel-option-meta {
    font-size: 9.5px;
    font-weight: 400;
  }
</style>
