<!-- Svelte 5 runes mode -->
<!--
  ByComponentColumn is By component's left column: its heading with Untick all, "Find a component
  or category", You own / All, Any of these / All of these once two terms are ticked (else a line
  of guidance), Close all / Open all, and one compact, plain, checkable three-level `TreeTable` of
  category, subcategory and component. A component row draws its picture, how many recipes under
  the page's filters use or make it (use it, when all terms must be used) and how many are held; a
  category row how many members it ticks. Untick all hands focus to the heading, and so does
  opening the page, whose row in the column is gone once it opens. One status line, always drawn,
  says when the search finds nothing or nothing is owned.

  Props:
  | prop | contract |
  | --- | --- |
  | `store` | the crafting store, for the component index, the ticks and the page's view |
  | `summaries` | every recipe the library lists, the pool the recipe counts are read over |
-->
<script>
  import { onMount, tick } from 'svelte';

  import Button from '../../components/Button.svelte';
  import SearchField from '../../components/SearchField.svelte';
  import SegmentedControl from '../../components/SegmentedControl.svelte';
  import TreeTable from '../../components/TreeTable.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import {
    componentRecipeCounts,
    componentTreeRows,
    componentTreeShape,
    liveTerms,
    termMatcher,
    toggleCategory,
    toggleComponent,
  } from '../../../model/componentTerms.js';
  import { effectiveView, scopeList } from '../../../model/recipeScopeList.js';

  let { store, summaries = [] } = $props();

  const K = 'FABRICATE.App.Crafting.Components';
  const uid = $props.id();
  let heading = $state(null);

  const picks = $derived(store.componentPicks);
  const shape = $derived(componentTreeShape(store.components));
  const terms = $derived(liveTerms(shape, picks.terms));
  const every = $derived(picks.mode === 'all' && terms.length > 1);
  const searching = $derived(picks.query.trim() !== '');
  // Counted under the page's own search and filters; in all mode, over the recipes it lists.
  const pool = $derived(
    scopeList(summaries, effectiveView(store.scope.view, summaries, store.categoryShape))
  );
  const counts = $derived.by(() => {
    const matches = every ? termMatcher(shape, terms, 'all') : null;
    return componentRecipeCounts(matches ? pool.filter(matches) : pool, every);
  });
  const tree = $derived(componentTreeRows(shape, terms, picks));
  const ownedCount = $derived(
    [...shape.components.values()].filter((item) => item.held > 0).length
  );
  const shut = $derived(tree.tops.length > 0 && tree.tops.every((id) => picks.closed.includes(id)));
  const expandedIds = $derived(
    tree.rows
      .filter((row) => row.kind === 'category' && (searching || !picks.closed.includes(row.id)))
      .map((row) => row.id)
  );

  const countWords = (count, one, many) => localize(count === 1 ? one : many, { count });
  const treeRowOf = (row) => {
    if (row.kind === 'category') {
      return {
        id: row.id,
        parentId: row.parentId,
        label: row.name,
        held: String(row.count),
        spoken: countWords(row.count, `${K}.AnyOfOne`, `${K}.AnyOf`),
      };
    }
    const uses = counts.get(row.componentId) ?? 0;
    return {
      id: row.id,
      parentId: row.parentId,
      label: row.name,
      img: resolveCraftingArt(row.img).art,
      sub: countWords(uses, `${K}.RecipesOne`, `${K}.Recipes`),
      muted: uses === 0 && !tree.checkedIds.includes(row.id),
      held: row.held > 0 ? localize(`${K}.Held`, { count: row.held }) : localize(`${K}.None`),
      spoken:
        row.held > 0 ? localize(`${K}.HeldLabel`, { count: row.held }) : localize(`${K}.NoneHeld`),
    };
  };
  const rows = $derived(tree.rows.map(treeRowOf));
  const columns = $derived([
    { key: 'label', rowHeader: true, label: localize(`${K}.TreeLabel`) },
    {
      key: 'held',
      cell: 'figure',
      label: localize(`${K}.HeldColumn`),
      cellLabel: (_value, row) => row.spoken,
      align: 'end',
      width: 'max-content',
    },
  ]);
  const shownOptions = $derived([
    { value: 'owned', label: localize(`${K}.Owned`), count: ownedCount },
    { value: 'all', label: localize(`${K}.All`), count: shape.components.size },
  ]);
  const modeOptions = $derived([
    { value: 'any', label: localize(`${K}.Any`) },
    { value: 'all', label: localize(`${K}.Every`) },
  ]);

  function check(id) {
    const row = tree.rows.find((entry) => entry.id === id);
    if (!row) return;
    picks.setTerms(
      row.kind === 'category'
        ? toggleCategory(shape, terms, id, tree.own)
        : toggleComponent(shape, terms, row.componentId)
    );
  }

  const status = $derived(
    rows.length > 0 ? '' : localize(searching ? `${K}.NoMatch` : `${K}.NoneOwned`)
  );

  // The row that opened the page leaves the column as it opens, so focus it left behind on the
  // body goes to the heading, as the open row keeps it on the other pages.
  onMount(() => {
    void tick().then(() => {
      const active = heading?.ownerDocument?.activeElement;
      if (!active || active === heading.ownerDocument.body) heading?.focus();
    });
  });

  // The button leaves with the ticks, so focus moves to the heading rather than to the page.
  async function untickAll() {
    picks.setTerms([]);
    await tick();
    heading?.focus();
  }
</script>

<div class="crafting-components" data-crafting-components>
  <div class="crafting-components-head">
    <h2
      class="crafting-components-title"
      tabindex="-1"
      data-keyboard-focus="true"
      bind:this={heading}
    >
      {localize(`${K}.Title`)}
    </h2>
    {#if terms.length > 0}
      <Button role="ghost" size="24" data-crafting-components-clear="" onclick={untickAll}>
        {localize(`${K}.UntickAll`)}
      </Button>
    {/if}
  </div>
  <div class="crafting-components-find">
    <SearchField
      value={picks.query}
      onChange={(value) => picks.setQuery(value)}
      placeholder={localize(`${K}.Find`)}
      ariaLabel={localize(`${K}.Find`)}
    />
  </div>
  <SegmentedControl
    fill
    options={shownOptions}
    value={picks.owned ? 'owned' : 'all'}
    ariaLabel={localize(`${K}.Shown`)}
    optionDataAttr="data-crafting-components-shown"
    onChange={(value) => picks.setOwned(value === 'owned')}
  />
  {#if terms.length > 1}
    <div class="crafting-components-mode">
      <span class="crafting-components-kicker" id={`${uid}-mode`}>
        {localize(`${K}.MatchLabel`)}
      </span>
      <SegmentedControl
        fill
        options={modeOptions}
        value={picks.mode}
        ariaLabel={localize(`${K}.MatchLabel`)}
        optionDataAttr="data-crafting-components-mode"
        onChange={(value) => picks.setMode(value)}
      />
    </div>
  {:else}
    <p class="crafting-components-hint">
      {localize(terms.length === 1 ? `${K}.HintOne` : `${K}.HintNone`)}
    </p>
  {/if}
  {#if !searching && rows.length > 0}
    <div class="crafting-components-head">
      <span class="crafting-components-kicker">{localize(`${K}.Categories`)}</span>
      <Button
        role="ghost"
        size="24"
        data-crafting-components-fold=""
        onclick={() => picks.setOpen(tree.tops, shut)}
      >
        {localize(shut ? `${K}.OpenAll` : `${K}.CloseAll`)}
      </Button>
    </div>
  {/if}
  {#if rows.length > 0}
    <TreeTable
      {rows}
      {columns}
      depth={3}
      ariaLabel={localize(`${K}.TreeLabel`)}
      density="compact"
      frame="plain"
      checkable
      checkLabel={localize(`${K}.CheckLabel`)}
      checkedIds={tree.checkedIds}
      mixedIds={tree.mixedIds}
      onCheck={check}
      {expandedIds}
      onToggle={(id, open) => picks.setOpen(id, open)}
      data-crafting-components-tree=""
    />
  {/if}
  <p
    class="crafting-components-hint crafting-components-status"
    role="status"
    data-crafting-components-empty={rows.length === 0 ? '' : undefined}
  >
    {status}
  </p>
</div>

<style>
  .crafting-components {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .crafting-components-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
    min-height: 24px;
  }

  .crafting-components-title {
    margin: 0;
    border: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--fab-text);
  }

  /* The search field grows along a row, so it sits in one rather than down the column. */
  .crafting-components-find {
    display: flex;
    --fab-search-min-width: 0;
  }

  .crafting-components-mode {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .crafting-components-kicker {
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fab-text-muted);
  }

  .crafting-components-hint {
    margin: 0;
    padding: 0 var(--fab-space-2);
    font-size: 12px;
    color: var(--fab-text-secondary);
  }

  /* The status line stays in the tree while it has nothing to say, taking no room. */
  .crafting-components-status:empty {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
