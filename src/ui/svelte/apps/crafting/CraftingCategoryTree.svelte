<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the recipe filters' own category tree, one TreeTable per crafting system, reused by the library column and a scope page's Filters panel, not a primitive for other screens -->
<!--
  CraftingCategoryTree is "Categories" in the recipe filters: one compact, plain, checkable
  `TreeTable` per crafting system under the system's glyph and name, each row with how many recipes
  it would list. Ticking a category ticks everything under it, and a category with some of its rows
  ticked draws part-ticked. With more than four systems each system folds under a `Disclosure`
  whose title is that head, open while it holds a tick. Untick all hands focus to the heading.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `shape` | `categoryTreeShape`'s answer | empty | the rows to draw; nothing draws without one |
  | `counts` | `Map` of id to `{ craftable, total }` | empty | each row's figures, from `countCategories` |
  | `ticked` | row ids | `[]` | the ticked rows, offered ones only |
  | `systemId` | id or `null` | `null` | the chosen crafting system, whose section alone draws |
  | `readinessCounted` | boolean | `true` | rows read "craftable / all"; off while Show decides readiness, when they read the total |
  | `folds` | `{ [id]: boolean }` or `null` | `null` | the open state of each category and folded system; `null` keeps it here |
  | `systemImages` | `{ [systemId]: url }` | `{}` | each system's picture for its head, as the library's system rows draw it; a system without one draws their layers glyph |

  Callbacks:
  - `onChange(ids)` — the ticks a press or Untick all asks for.
  - `onFold(id, open)` — a category or system opened or closed, while `folds` is given.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../components/Button.svelte';
  import Disclosure from '../../components/Disclosure.svelte';
  import TreeTable from '../../components/TreeTable.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import {
    categoryTreeSections,
    inSystem,
    toggleCategory,
  } from '../../../model/playerCategoryTree.js';
  import { categoryRowName } from './categoryTreeWords.js';

  let {
    shape = null,
    counts = new Map(),
    ticked = [],
    systemId = null,
    readinessCounted = true,
    folds = null,
    systemImages = {},
    onChange = null,
    onFold = null,
  } = $props();

  const FOLD_SYSTEMS_ABOVE = 4;
  const uid = $props.id();
  const headingId = `${uid}-categories`;
  let ownFolds = $state({});
  let heading = $state(null);
  const foldMap = $derived(folds ?? ownFolds);

  const sections = $derived(
    shape ? categoryTreeSections(shape, counts, ticked, systemId).filter((s) => s.rows.length) : []
  );
  const folding = $derived(sections.length > FOLD_SYSTEMS_ABOVE);
  const countText = (row) =>
    readinessCounted ? `${row.craftable} / ${row.total}` : String(row.total);
  const spokenCount = (row) => {
    const count = { count: row.total };
    if (readinessCounted)
      return localize('FABRICATE.App.Crafting.Filters.Categories.CountCraftable', row);
    if (row.total === 1)
      return localize('FABRICATE.App.Crafting.Filters.Categories.CountTotalOne', count);
    return localize('FABRICATE.App.Crafting.Filters.Categories.CountTotal', count);
  };
  const columns = $derived([
    {
      key: 'label',
      rowHeader: true,
      label: localize('FABRICATE.App.Crafting.Browser.CategoryFilterLabel'),
    },
    {
      key: 'count',
      cell: 'figure',
      label: localize(
        readinessCounted
          ? 'FABRICATE.App.Crafting.Column.LibraryCounts'
          : 'FABRICATE.App.Crafting.Filters.Categories.Recipes'
      ),
      cellLabel: (_value, row) => row.spoken,
      align: 'end',
      width: 'max-content',
    },
  ]);
  const rowsOf = (section) =>
    section.rows.map((row) => ({
      id: row.id,
      parentId: row.parentId,
      label: categoryRowName(row, localize),
      muted: row.muted,
      count: countText(row),
      spoken: spokenCount(row),
    }));
  // Every category starts open; a folded system starts closed unless it holds a tick.
  const openIdsOf = (section) =>
    section.rows.filter((row) => !row.parentId && foldMap[row.id] !== false).map((row) => row.id);
  const systemKey = (id) => `system:${id}`;
  const systemOpen = (id) => foldMap[systemKey(id)] ?? ticked.some((key) => inSystem(key, id));

  // The button leaves with the ticks, so focus moves to the heading rather than to the page.
  async function untickAll() {
    onChange?.([]);
    await tick();
    heading?.focus();
  }

  function fold(id, open) {
    if (folds) onFold?.(id, open);
    else ownFolds = { ...ownFolds, [id]: open };
  }
</script>

{#snippet table(section)}
  <TreeTable
    rows={rowsOf(section)}
    {columns}
    ariaLabel={localize('FABRICATE.App.Crafting.Filters.Categories.TreeLabel', {
      system: section.systemName,
    })}
    density="compact"
    frame="plain"
    checkable
    checkedIds={section.checkedIds}
    mixedIds={section.mixedIds}
    onCheck={(id) => onChange?.(toggleCategory(shape, ticked, id))}
    expandedIds={openIdsOf(section)}
    onToggle={fold}
    data-crafting-category-section={section.systemId}
  />
{/snippet}

{#snippet systemHead(section)}
  <span class="crafting-category-system-head">
    {#if systemImages?.[section.systemId]}
      <img class="crafting-category-system-glyph" src={systemImages[section.systemId]} alt="" />
    {:else}
      <i class="crafting-category-system-glyph fas fa-layer-group" aria-hidden="true"></i>
    {/if}
    <span class="crafting-category-system-name">{section.systemName}</span>
  </span>
{/snippet}

{#if sections.length > 0}
  <div
    class="crafting-category-tree"
    role="group"
    aria-labelledby={headingId}
    data-crafting-category-tree
  >
    <div class="crafting-category-tree-head">
      <span
        class="crafting-category-tree-title"
        id={headingId}
        tabindex="-1"
        data-keyboard-focus="true"
        bind:this={heading}>{localize('FABRICATE.App.Crafting.Filters.Categories.Title')}</span
      >
      {#if ticked.length > 0}
        <Button role="ghost" size="24" data-crafting-categories-clear="" onclick={untickAll}>
          {localize('FABRICATE.App.Crafting.Filters.Categories.UntickAll')}
        </Button>
      {:else if readinessCounted}
        <span class="crafting-category-tree-caption"
          >{localize('FABRICATE.App.Crafting.Column.LibraryCounts')}</span
        >
      {/if}
    </div>
    {#each sections as section (section.systemId)}
      {#if folding}
        <Disclosure
          density="compact"
          level={4}
          open={systemOpen(section.systemId)}
          data-crafting-category-system={section.systemId}
          onToggle={(open) => fold(systemKey(section.systemId), open)}
        >
          {#snippet title()}{@render systemHead(section)}{/snippet}
          {#snippet body()}{@render table(section)}{/snippet}
        </Disclosure>
      {:else}
        <div class="crafting-category-system" data-crafting-category-system={section.systemId}>
          {@render systemHead(section)}
          {@render table(section)}
        </div>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .crafting-category-tree {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .crafting-category-tree-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
    min-height: 24px;
  }

  .crafting-category-system {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .crafting-category-system-head {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .crafting-category-system > .crafting-category-system-head {
    padding: var(--fab-space-1) var(--fab-space-2) 0;
  }

  .crafting-category-system-name {
    overflow: hidden;
    color: var(--fab-text);
    font-size: 12.5px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .crafting-category-system-glyph {
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: 6px;
    object-fit: cover;
    color: var(--fab-text-secondary);
    font-size: 12px;
    text-align: center;
  }

  .crafting-category-tree-title,
  .crafting-category-tree-caption {
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fab-text-muted);
  }
</style>
