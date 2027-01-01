<!-- Svelte 5 runes mode -->
<!--
  ShoppingList is the shopping page: a heading with Clear list, three neutral stat boxes, the queued
  recipes, and beside them what is still to find, what is in hand, and the tools to get or repair.
  With nothing queued the heading stands alone above an empty state that fills the page and offers a way back to the recipes. Two columns at the page's own width of
  720px or more, one below it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `aggregate` | aggregate from `aggregateShoppingList` | `null` | Totals already summed over the queue, each row carrying the aggregator's stamped `key`. |
  | `entries` | `{ recipeId, quantity, name, img, status, requirementGap, redacted, missing }[]` | `[]` | The queue, in order. A `missing` recipe can only be removed, and a `redacted` one states no status. |

  Callbacks:
  - `onQuantity(recipeId, quantity)`, `onRemove(recipeId)`, `onOpen(recipeId)`, `onClear()`, `onBrowse()`.

  Invariants:
  - A removed row, or Clear, leaves focus on the next row's open button (Remove on a missing recipe), else on Browse all recipes.
  - The open button carries `data-shopping-entry`, which the details pane's focus return reads.
-->
<script>
  import { tick } from 'svelte';
  import Button from '../../components/Button.svelte';
  import Chip from '../../components/Chip.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import StatBox from '../../components/StatBox.svelte';
  import Stepper from '../../components/Stepper.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { normalizeEssenceIcon } from '../../util/essenceIcons.js';
  import { localize } from '../../util/foundryBridge.js';
  import { MAX_SHOPPING_QUANTITY } from '../../util/shoppingListAggregator.js';
  import { buildShoppingPlan, recipeStatusChip } from './shoppingRows.js';

  let {
    aggregate = null,
    entries = [],
    onQuantity = null,
    onRemove = null,
    onOpen = null,
    onClear = null,
    onBrowse = null,
  } = $props();

  let root = $state(null);

  const queued = $derived(Array.isArray(entries) ? entries : []);
  const isEmpty = $derived(queued.length === 0);
  const plan = $derived(buildShoppingPlan(aggregate));

  const ofRecipe = (attribute, key, recipeId) =>
    [...(root?.querySelectorAll(attribute) ?? [])].find((node) => node.dataset[key] === recipeId);

  // A recipe that is gone cannot be opened, so its Remove takes the focus instead.
  const focusRow = (recipeId) =>
    (
      ofRecipe('[data-shopping-entry]', 'shoppingEntry', recipeId) ??
      ofRecipe('[data-shopping-remove]', 'shoppingRemove', recipeId)
    )?.focus();

  // The row that takes focus when another leaves: the one after it, else the one before.
  async function removeRow(recipeId) {
    const index = queued.findIndex((entry) => entry.recipeId === recipeId);
    const neighbour = queued[index + 1] ?? queued[index - 1] ?? null;
    onRemove?.(recipeId);
    await tick();
    if (neighbour) focusRow(neighbour.recipeId);
    else root?.querySelector('[data-shopping-browse]')?.focus();
  }

  async function clearList() {
    onClear?.();
    await tick();
    root?.querySelector('[data-shopping-browse]')?.focus();
  }
</script>

{#snippet thumb(row)}
  {#if row.isEssence}
    <Medallion icon={normalizeEssenceIcon(row.icon)} size={30} glyph={12} />
  {:else}
    <Medallion {...resolveCraftingArt(row.img)} alt="" size={30} />
  {/if}
{/snippet}

{#snippet componentRow(row, done)}
  <ListRow role="listitem" name={row.name} truncateName density="dense" markSize={30}>
    {#snippet leading()}{@render thumb(row)}{/snippet}
    {#snippet meta()}
      {#if !row.isCurrency}
        {done
          ? localize('FABRICATE.App.Crafting.Shopping.Enough')
          : localize('FABRICATE.App.Crafting.Shopping.GetMore', { count: row.missing })}
      {/if}
    {/snippet}
    {#snippet trailing()}{@render chip(row, done)}{/snippet}
  </ListRow>
{/snippet}

{#snippet recipeMeta(entry)}
  {#if entry.missing}
    {localize('FABRICATE.App.Crafting.Shopping.RecipeMissingHint')}
  {:else if !entry.redacted}
    {@const state = recipeStatusChip(entry)}
    <Chip
      class="crafting-shopping-status"
      density="list"
      emphasis="plain"
      truncate
      tone={state.tone}
      icon={state.icon}
      title={state.label}
      data-status-kind={state.kind}
      data-crafting-status={state.status}>{state.label}</Chip
    >
  {/if}
{/snippet}

{#snippet chip(row, done)}
  {#if row.chip}
    <Chip
      density="list"
      emphasis="solid"
      tone={row.chip.tone}
      data-shopping-chip={row.chip.mode}
      title={row.chip.title}>{row.chip.label}</Chip
    >
  {:else}
    <Chip
      density="list"
      emphasis="solid"
      mono
      tone={done ? 'positive' : 'danger'}
      data-shopping-chip="ratio"
    >
      <span aria-hidden="true"
        >{localize('FABRICATE.App.Crafting.Shopping.HaveNeed', {
          have: row.have,
          need: row.need,
        })}</span
      ><span class="visually-hidden"
        >{localize('FABRICATE.App.Crafting.Shopping.HaveNeedSpoken', {
          have: row.have,
          need: row.need,
        })}</span
      >
    </Chip>
  {/if}
{/snippet}

<section class="crafting-shopping" data-crafting-shopping bind:this={root}>
  <header class="crafting-shopping-head">
    <h2 class="crafting-shopping-title">{localize('FABRICATE.App.Crafting.Shopping.Title')}</h2>
    {#if !isEmpty}
      <Button role="ghost" class="crafting-shopping-clear" icon="fas fa-xmark" onclick={clearList}>
        {localize('FABRICATE.App.Crafting.Shopping.Clear')}
      </Button>
    {/if}
  </header>

  {#if !isEmpty}
    <div class="crafting-shopping-summary" data-shopping-summary>
      <StatBox
        value={String(queued.length)}
        label={localize('FABRICATE.App.Crafting.Shopping.PlannedRecipes')}
        data-summary="recipes"
      />
      <StatBox
        value={String(plan.toFindCount)}
        label={localize('FABRICATE.App.Crafting.Shopping.MissingComponents')}
        data-summary="components"
      />
      <StatBox
        value={String(plan.tools.length)}
        label={localize('FABRICATE.App.Crafting.Shopping.UnavailableTools')}
        data-summary="tools"
      />
    </div>
  {/if}

  <div class="crafting-shopping-scroll">
    {#if isEmpty}
      <div class="crafting-shopping-empty" data-crafting-shopping-empty>
        <EmptyState
          fill
          icon="fas fa-cart-shopping"
          title={localize('FABRICATE.App.Crafting.Shopping.EmptyTitle')}
          hint={localize('FABRICATE.App.Crafting.Shopping.EmptyHint')}
        >
          <Button icon="fas fa-layer-group" data-shopping-browse="" onclick={() => onBrowse?.()}>
            {localize('FABRICATE.App.Crafting.Shopping.Browse')}
          </Button>
        </EmptyState>
      </div>
    {:else}
      <div class="crafting-shopping-columns">
        <section class="crafting-shopping-section" data-shopping-recipes>
          <Kicker as="h3">{localize('FABRICATE.App.Crafting.Shopping.RecipesTitle')}</Kicker>
          <div class="crafting-shopping-list" role="list">
            {#each queued as entry (entry.recipeId)}
              <ListRow
                class="crafting-shopping-recipe"
                role="listitem"
                name={entry.name}
                truncateName
                density="dense"
                markSize={30}
                {...resolveCraftingArt(entry.img)}
                onOpen={entry.missing ? null : () => onOpen?.(entry.recipeId)}
                ariaLabel={localize('FABRICATE.App.Crafting.Shopping.Open', { name: entry.name })}
                openProps={{
                  'data-shopping-entry': entry.missing ? undefined : entry.recipeId,
                  class: 'crafting-shopping-open',
                }}
              >
                {#snippet meta()}{@render recipeMeta(entry)}{/snippet}
                {#snippet trailing()}{@render rowControls(entry)}{/snippet}
              </ListRow>
            {/each}
          </div>
        </section>

        <div class="crafting-shopping-plan">
          {#if plan.still.length > 0}
            <section class="crafting-shopping-section" data-shopping-acquire-components="">
              <Kicker as="h3"
                >{localize('FABRICATE.App.Crafting.Shopping.AcquireComponents')}</Kicker
              >
              <div class="crafting-shopping-list" role="list">
                {#each plan.still as row (row.key)}
                  {@render componentRow(row, false)}
                {/each}
              </div>
            </section>
          {:else}
            <p class="crafting-shopping-done" data-shopping-nothing-to-find>
              <i class="fas fa-circle-check" aria-hidden="true"></i>
              {localize('FABRICATE.App.Crafting.Shopping.NothingToFind')}
            </p>
          {/if}

          {#if plan.tools.length > 0}
            <section class="crafting-shopping-section" data-shopping-acquire-tools="">
              <Kicker as="h3">{localize('FABRICATE.App.Crafting.Shopping.AcquireTools')}</Kicker>
              <div class="crafting-shopping-list" role="list">
                {#each plan.tools as tool (tool.key)}
                  <ListRow
                    role="listitem"
                    name={tool.name}
                    truncateName
                    density="dense"
                    markSize={30}
                    {...resolveCraftingArt(tool.img)}
                  >
                    {#snippet meta()}{localize(
                        'FABRICATE.App.Crafting.Shopping.ToolMeta'
                      )}{/snippet}
                    {#snippet trailing()}{@render toolChip(tool)}{/snippet}
                  </ListRow>
                {/each}
              </div>
            </section>
          {/if}

          {#if plan.inHand.length > 0}
            <section class="crafting-shopping-section" data-shopping-in-hand="">
              <Kicker as="h3">{localize('FABRICATE.App.Crafting.Shopping.InHand')}</Kicker>
              <div class="crafting-shopping-list" role="list">
                {#each plan.inHand as row (row.key)}
                  {@render componentRow(row, true)}
                {/each}
              </div>
            </section>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</section>

{#snippet toolChip(tool)}
  <Chip
    density="list"
    emphasis="solid"
    tone={tool.needsRepair ? 'warning' : 'danger'}
    icon={tool.needsRepair ? 'fas fa-wrench' : 'fas fa-cart-plus'}
    data-shopping-tool-mode={tool.needsRepair ? 'repair' : 'acquire'}
  >
    {localize(
      tool.needsRepair
        ? 'FABRICATE.App.Crafting.Shopping.ToolBroken'
        : 'FABRICATE.App.Crafting.Shopping.ToolMissing'
    )}
  </Chip>
{/snippet}

{#snippet rowControls(entry)}
  <span class="crafting-shopping-controls">
    <Stepper
      size="26"
      value={entry.quantity}
      min={1}
      max={MAX_SHOPPING_QUANTITY}
      ariaLabel={localize('FABRICATE.App.Crafting.Shopping.Quantity', { name: entry.name })}
      decrementLabel={localize('FABRICATE.App.Crafting.Shopping.Fewer', { name: entry.name })}
      incrementLabel={localize('FABRICATE.App.Crafting.Shopping.More', { name: entry.name })}
      onChange={(value) => onQuantity?.(entry.recipeId, value)}
    />
    <IconButton
      role="ghost"
      size="26"
      class="crafting-shopping-remove"
      data-shopping-remove={entry.recipeId}
      ariaLabel={localize('FABRICATE.App.Crafting.Shopping.Remove', { name: entry.name })}
      icon="fas fa-xmark"
      onclick={() => removeRow(entry.recipeId)}
    />
  </span>
{/snippet}

<style>
  /* The page's own width decides the columns, so the details pane opening beside it narrows it
     and the layout follows. */
  .crafting-shopping {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    height: 100%;
    min-height: 0;
  }

  /* The heading and stat boxes stay put; the lists scroll beneath them. */
  .crafting-shopping-scroll {
    container-type: inline-size;
    container-name: fabricate-shopping;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
  }

  /* One line tall, so the heading keeps the library heading's height with or without the taller
     Clear button, centred on it; the padding keeps that button off the tiles. */
  .crafting-shopping-head {
    flex: 0 0 auto;
    box-sizing: content-box;
    height: 1lh;
    padding-bottom: var(--fab-space-3);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .crafting-shopping-title {
    margin: 0;
    border: 0;
    font-family: var(--fab-font-serif);
    font-size: 18px;
    font-weight: 600;
  }

  /* A plain chip keeps its inset, so the glyph is pulled back to line up under the name. */
  :global(.crafting-shopping-status) {
    margin-inline-start: calc(-1 * var(--fab-space-2));
  }

  .crafting-shopping-summary {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
    gap: var(--fab-space-2);
  }

  .crafting-shopping-empty {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .crafting-shopping-columns,
  .crafting-shopping-plan {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .crafting-shopping-section {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .crafting-shopping-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }

  .crafting-shopping-controls {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
  }

  .crafting-shopping-done {
    margin: 0;
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    color: var(--fab-text-muted);
  }

  @container fabricate-shopping (min-width: 720px) {
    .crafting-shopping-columns {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      align-items: start;
    }
  }

  /* A recipe row too narrow for name and controls side by side puts the controls on their own line. */
  @container fabricate-shopping (max-width: 360px) {
    .crafting-shopping :global(.crafting-shopping-recipe) {
      flex-wrap: wrap;
    }

    .crafting-shopping :global(.crafting-shopping-recipe .fabricate-list-row-open) {
      flex: 1 1 100%;
    }
  }
</style>
