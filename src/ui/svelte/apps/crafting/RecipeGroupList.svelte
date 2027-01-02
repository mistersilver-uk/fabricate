<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the crafting view's own scrolling recipe list, shared by the library and the scope pages, whose group heads are Disclosure; it is not a primitive for other screens -->
<!--
  RecipeGroupList is the one scrolling list of a recipe page: its recipes, ungrouped as one list,
  or under a heading per group, each heading a `Disclosure` whose body is that group's own list.
  It draws in batches over one flat sequence of headings and recipes, so the batch, the arrow
  keys and `reveal` all work on that sequence, drawn or not; a folded group's recipes are not in
  it. Up and Down step one heading or recipe in reading order.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `groups` | `groupRecipes` groups | `[]` | in heading order; one group of kind `all` draws no heading, and a group's own `title` and `icon` head it |
  | `folds` | group keys | `[]` | the folded groups |
  | `craftableCounts` | boolean | `true` | a heading counts its craftable recipes too; off while a readiness filter decides them |
  | `columns` | boolean | `true` | two columns where the page is wide enough |
  | `resetToken` | any | `0` | a changed value starts the list over, at the top |
  | `renderedRows` | number | `0` | headings and recipes drawn so far, so a returning page draws as many again |

  Snippets:
  - `row(recipe, group)` — one recipe's `RecipeListRow`, a `role="listitem"` carrying `data-recipe-id`.

  Callbacks:
  - `onFold(key, folded)` — a heading was pressed, or `reveal` opens a folded group.
  - `onExitTop()` — Up from the first heading or recipe.
  - `onRenderedChange(count)` — the count drawn changed.

  Rest spread:
  - `{...rest}` lands on the scrolling element, which is the list itself while ungrouped, written
    before its classes; `class` is a named prop, appended to them.
-->
<script>
  import { tick, untrack } from 'svelte';
  import Disclosure from '../../components/Disclosure.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { listEntries } from '../../../model/craftingLibraryOrder.js';
  import { BATCH_STEP, clampRendered, nearEnd, renderedThrough } from './recipeListWindow.js';

  let {
    groups = [],
    folds = [],
    craftableCounts = true,
    columns = true,
    resetToken = 0,
    renderedRows = 0,
    onFold = null,
    onExitTop = null,
    onRenderedChange = null,
    row,
    class: extraClass = '',
    ...rest
  } = $props();

  const READINESS_LABELS = {
    craftable: 'FABRICATE.App.Crafting.Scope.Group.Readiness.Craftable',
    almost: 'FABRICATE.App.Crafting.Scope.Group.Readiness.Almost',
    tool: 'FABRICATE.App.Crafting.Scope.Group.Readiness.Tool',
    check: 'FABRICATE.App.Crafting.Scope.Group.Readiness.Check',
    short: 'FABRICATE.App.Crafting.Scope.Group.Readiness.Short',
  };
  const READINESS_ICONS = {
    craftable: 'fas fa-circle-check',
    almost: 'fas fa-puzzle-piece',
    tool: 'fas fa-screwdriver-wrench',
    check: 'fas fa-circle-question',
    short: 'fas fa-cube',
  };

  let list = $state(null);
  let rendered = $state(untrack(() => renderedRows));

  const grouped = $derived(!(groups.length === 1 && groups[0].kind === 'all'));
  const entries = $derived(listEntries(groups, folds));
  const total = $derived(entries.length);
  const drawn = $derived(clampRendered(rendered, total));
  const folded = $derived(new Set(folds));
  // The groups as far as the batch reaches: each heading, then as many of its recipes as fit.
  const shown = $derived.by(() => {
    let budget = drawn;
    const out = [];
    for (const group of groups) {
      if (budget <= 0) break;
      if (grouped) budget -= 1;
      const recipes = grouped && folded.has(group.key) ? [] : group.recipes.slice(0, budget);
      budget -= recipes.length;
      out.push({ group, recipes });
    }
    return out;
  });
  // Built when the list changes, so a key press finds its place without scanning the list.
  const placeOf = $derived(
    new Map(
      entries.map((entry, index) => [
        entry.heading ? `#${entry.heading.key}` : entry.recipe.id,
        index,
      ])
    )
  );

  let observedToken = untrack(() => resetToken);
  $effect.pre(() => {
    const token = resetToken;
    if (token === observedToken) return;
    observedToken = token;
    untrack(() => {
      rendered = 0;
      if (list) list.scrollTop = 0;
    });
  });

  $effect(() => {
    onRenderedChange?.(drawn);
  });

  function growIfNearEnd() {
    if (list && drawn < total && nearEnd(list)) rendered = drawn + BATCH_STEP;
  }
  $effect(() => {
    void shown.length;
    growIfNearEnd();
  });

  /** Draw the recipe `id` wherever it is, opening its group when it is folded. */
  export function reveal(id) {
    const group = groups.find((entry) => entry.recipes.some((item) => item.id === id));
    if (!group) return;
    const open = folds.filter((key) => key !== group.key);
    if (open.length !== folds.length) onFold?.(group.key, false);
    const index = listEntries(groups, open).findIndex((entry) => entry.recipe?.id === id);
    rendered = renderedThrough(drawn, index, listEntries(groups, open).length);
  }

  const stops = () =>
    list?.querySelectorAll('.fabricate-disclosure-head, .crafting-recipe-row-main');

  /** Focus the heading or recipe at `index` of the flat sequence, drawing it first. */
  export async function focusEntry(index) {
    rendered = renderedThrough(drawn, index, total);
    await tick();
    stops()?.[index]?.focus();
  }

  function placeOfTarget(target) {
    const recipe = target?.closest?.('[data-recipe-id]');
    if (recipe) return placeOf.get(recipe.dataset.recipeId);
    const heading = target?.closest?.('.fabricate-disclosure-heading');
    const group = heading?.closest('[data-crafting-group]');
    return group ? placeOf.get(`#${group.dataset.craftingGroup}`) : undefined;
  }

  function onKeydown(event) {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const index = placeOfTarget(event.target);
    if (index === undefined) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    if (index + step < 0) onExitTop?.();
    else if (index + step < total) void focusEntry(index + step);
  }

  const headingName = (group) =>
    group.kind === 'readiness'
      ? localize(READINESS_LABELS[group.readiness])
      : group.kind === 'category' && group.systemName
        ? localize('FABRICATE.App.Crafting.Scope.Group.InSystem', {
            system: group.systemName,
            category: group.categoryName,
          })
        : (group.title ?? group.categoryName ?? group.systemName);
  const headingIcon = (group) =>
    group.icon ??
    (group.kind === 'readiness'
      ? READINESS_ICONS[group.readiness]
      : group.kind === 'category'
        ? 'fas fa-folder-open'
        : 'fas fa-layer-group');
</script>

{#snippet rows(recipes, group, label)}
  <div class={['crafting-group-list', { 'is-columns': columns }]} role="list" aria-label={label}>
    {#each recipes as recipe (recipe.id)}
      {@render row(recipe, group)}
    {/each}
  </div>
{/snippet}

<div
  {...rest}
  class={['crafting-group-scroller', extraClass, { 'is-columns': columns && !grouped }]}
  role={grouped ? undefined : 'list'}
  bind:this={list}
  onscroll={growIfNearEnd}
  onkeydown={onKeydown}
>
  {#if grouped}
    {#each shown as { group, recipes } (group.key)}
      <Disclosure
        class="crafting-group"
        density="compact"
        open={!folded.has(group.key)}
        data-crafting-group={group.key}
        onToggle={(open) => onFold?.(group.key, !open)}
      >
        {#snippet title()}
          <span class="crafting-group-title">
            <i class={['crafting-group-icon', headingIcon(group)]} aria-hidden="true"></i>
            {headingName(group)}
          </span>
        {/snippet}
        {#snippet head()}
          {@const counted = { craftable: group.craftable, count: group.recipes.length }}
          <span class="crafting-group-count" data-crafting-group-count>
            {#if craftableCounts}
              <!-- The shorthand is for the eye; a screen reader hears the count in full. -->
              <span aria-hidden="true"
                >{localize('FABRICATE.App.Crafting.Scope.Group.CountCraftable', counted)}</span
              ><span class="visually-hidden"
                >{localize('FABRICATE.App.Crafting.Scope.Group.CountCraftableLabel', counted)}</span
              >
            {:else}
              {group.recipes.length}
            {/if}
          </span>
        {/snippet}
        {#snippet body()}
          {#if recipes.length > 0}{@render rows(recipes, group, headingName(group))}{/if}
        {/snippet}
      </Disclosure>
    {/each}
  {:else}
    {#each shown[0]?.recipes ?? [] as recipe (recipe.id)}
      {@render row(recipe, groups[0])}
    {/each}
  {/if}
</div>

<style>
  .crafting-group-scroller {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: var(--fab-space-2);
    overflow-y: auto;
    padding-right: var(--fab-space-2xs);
  }

  .crafting-group-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--fab-space-2);
  }

  /* Two columns follow the page's width, not the window's: an open details pane narrows the page
     and the list falls back to one column, still in reading order. */
  @container crafting-library (min-width: 720px) {
    .crafting-group-scroller.is-columns,
    .crafting-group-list.is-columns {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .crafting-group-title {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-group-icon {
    color: var(--fab-accent);
  }

  .crafting-group-count {
    margin-inline-start: auto;
    font-family: var(--fab-font-mono);
    font-size: 11px;
    /* The muted ink falls under 4.5:1 on the head's hover fill. */
    color: var(--fab-text-secondary);
  }
</style>
