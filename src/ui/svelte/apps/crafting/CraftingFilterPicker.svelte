<!--
  One several-ticks recipe filter in the left column, such as Show or Time to make: a caption over
  `SearchablePopover`'s multi-select with no query field, so the trigger holds the listbox contract.
  Each tick commits as it is made, and each row draws the shared box, an optional glyph, its name
  and how many recipes choosing it would list.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `caption` | localized string | `''` | the filter's name, drawn above the trigger and read with its value |
  | `options` | `{ id, label, icon?, count }[]` | `[]` | every row, in order; `count` is a number |
  | `value` | option ids | `[]` | the ticked rows |
  | `summary` | localized string | `''` | the trigger's text for the ticked rows |
  | `hook` | string | `''` | written as `data-crafting-filter-picker` on the field, beside the ticked ids, and on its trigger |
  | `clearLabel` | localized string | `''` | a footer button that unticks every row and closes; none when blank |

  Callbacks:
  - `onToggle(id)` — a row was pressed; the caller ticks or unticks it.
  - `onClear()` — the footer button was pressed.
-->
<script>
  import Button from '../../components/Button.svelte';
  import SearchablePopover from '../../components/SearchablePopover.svelte';
  import SelectionCheckbox from '../../components/SelectionCheckbox.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let {
    caption = '',
    options = [],
    value = [],
    summary = '',
    hook = '',
    clearLabel = '',
    onToggle = () => {},
    onClear = () => {},
  } = $props();

  // The panel matches the trigger's width, so the upper bound is effectively unbounded.
  const TRIGGER_WIDTH_BAND = Object.freeze({ min: 200, max: 4096 });

  const rows = $derived(
    options.map((option) => ({
      id: option.id,
      label: option.label,
      icon: option.icon ?? '',
      count: option.count,
      data: { 'data-crafting-filter-option': option.id },
    }))
  );
</script>

{#snippet row(option)}
  <SelectionCheckbox decorative density="compact" checked={value.includes(option.id)} />
  {#if option.icon}
    <i class={`crafting-filter-glyph ${option.icon}`} aria-hidden="true"></i>
  {/if}
  <span class="crafting-filter-name">{option.label}</span>
  <span class="crafting-filter-count" data-crafting-filter-count={option.id}>{option.count}</span>
{/snippet}

{#snippet clearFooter({ close })}
  <div class="crafting-filter-footer">
    <Button
      role="ghost"
      fullWidth
      data-crafting-filter-clear={hook}
      disabled={value.length === 0}
      onclick={() => {
        onClear();
        close();
      }}
    >
      <i class="fas fa-xmark" aria-hidden="true"></i>
      {clearLabel}
    </Button>
  </div>
{/snippet}

<div
  class="crafting-filter-field"
  data-crafting-filter-picker={hook}
  data-crafting-filter-value={value.join(' ')}
>
  <span class="crafting-filter-caption" aria-hidden="true">{caption}</span>
  <SearchablePopover
    multiple
    showSearch={false}
    triggerHasPopup="listbox"
    options={rows}
    {value}
    pickerClass="fabricate-select crafting-filter-picker"
    triggerClass="fabricate-select-trigger fabricate-select-trigger-inline"
    valueClass="fabricate-select-value"
    triggerLabel={summary}
    triggerTitle={summary}
    triggerProps={{ 'data-crafting-filter-trigger': hook }}
    ariaLabel={localize('FABRICATE.App.Crafting.Filters.Name', { label: caption, summary })}
    panelLabel={caption}
    optionClass="crafting-filter-option"
    minWidth={TRIGGER_WIDTH_BAND.min}
    maxWidth={TRIGGER_WIDTH_BAND.max}
    option={row}
    footer={clearLabel ? clearFooter : undefined}
    onSelect={onToggle}
  />
</div>

<style>
  .crafting-filter-field {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
  }
  .crafting-filter-caption {
    font-size: 11px;
    color: var(--fab-text-muted);
  }
  .crafting-filter-field :global(.fabricate-select-trigger) {
    width: 100%;
    background: var(--fab-surface);
  }
  .crafting-filter-glyph {
    flex: none;
    width: 14px;
    color: var(--fab-text-muted);
    font-size: 11px;
    text-align: center;
  }
  .crafting-filter-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    font-size: 12px;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .crafting-filter-count {
    flex: none;
    color: var(--fab-text-muted);
    font-family: var(--fab-font-mono);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  .crafting-filter-footer {
    padding-top: var(--fab-space-1);
    border-top: 1px solid var(--fab-border);
  }
</style>
