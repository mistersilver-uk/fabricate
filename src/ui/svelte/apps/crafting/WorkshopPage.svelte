<!-- Svelte 5 runes mode -->
<!--
  WorkshopPage is the Crafting tab's landing page: "{Name}'s workshop", a field to find any recipe,
  and one sideways shelf per set of recipes the character has. A shelf is drawn only when it holds
  items, holds at most 12 of them, and says how many it has in View all. It is prop-driven; the
  host opens what View all and the search name.

  Props:
  | prop | contract |
  | --- | --- |
  | `name` | the character's name; the title uses its first word, or reads "Your workshop" with none |
  | `shelves` | `workshopShelves`' answer: `systems`, `shopping`, `favourites`, `craftable`, `almost` and `newly` |
  | `selectedRecipeId`, `worldClock` | the open recipe and the clock the cards' New mark reads |

  Callbacks:
  - `onSearch(query)` — the first text typed in "Find any recipe"; the host opens Search results.
  - `onViewAll(shelf)` — a shelf's View all, by `newly`, `shopping`, `systems`, `favourites`,
    `craftable` or `almost`.
  - `onOpenSystem(id)` — a system card.
  - `onSelect(id)` — a recipe card.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import SearchField from '../../components/SearchField.svelte';
  import Shelf from '../../components/Shelf.svelte';
  import RecipeCard from './RecipeCard.svelte';
  import SystemCard from './SystemCard.svelte';

  let {
    name = '',
    shelves,
    selectedRecipeId = null,
    worldClock = null,
    onSearch = null,
    onViewAll = null,
    onOpenSystem = null,
    onSelect = null,
  } = $props();

  const SYSTEM_WIDTH = 300;
  const first = $derived(
    String(name ?? '')
      .trim()
      .split(/\s+/)[0] ?? ''
  );
  const title = $derived(
    first
      ? localize('FABRICATE.App.Crafting.Workshop.Title', { name: first })
      : localize('FABRICATE.App.Crafting.Workshop.TitleUnnamed')
  );

  // The shelves in the prototype's order.
  const KINDS = ['newly', 'shopping', 'systems', 'favourites', 'craftable', 'almost'];
  const TITLES = {
    newly: 'FABRICATE.App.Crafting.Workshop.Newly.Title',
    shopping: 'FABRICATE.App.Crafting.Workshop.Shopping.Title',
    systems: 'FABRICATE.App.Crafting.Workshop.Systems.Title',
    favourites: 'FABRICATE.App.Crafting.Workshop.Favourites.Title',
    craftable: 'FABRICATE.App.Crafting.Workshop.Craftable.Title',
    almost: 'FABRICATE.App.Crafting.Workshop.Almost.Title',
  };
  const HINTS = {
    shopping: 'FABRICATE.App.Crafting.Workshop.Shopping.Hint',
    favourites: 'FABRICATE.App.Crafting.Workshop.Favourites.Hint',
    almost: 'FABRICATE.App.Crafting.Workshop.Almost.Hint',
  };
</script>

<div class="workshop" data-crafting-workshop>
  <header class="workshop-header">
    <h1 class="workshop-title" data-workshop-title>{title}</h1>
    <SearchField
      class="crafting-browser-search workshop-search"
      value=""
      onChange={(value) => {
        if (String(value).trim() !== '') onSearch?.(value);
      }}
      placeholder={localize('FABRICATE.App.Crafting.Workshop.SearchPlaceholder')}
      ariaLabel={localize('FABRICATE.App.Crafting.Workshop.SearchPlaceholder')}
    >
      {#snippet countLabel()}
        <kbd class="workshop-key" aria-hidden="true">/</kbd>
      {/snippet}
    </SearchField>
  </header>

  {#each KINDS as kind (kind)}
    {#if (shelves?.[kind]?.length ?? 0) > 0}
      <Shelf
        title={localize(TITLES[kind])}
        hint={HINTS[kind] ? localize(HINTS[kind]) : ''}
        items={shelves[kind]}
        itemWidth={kind === 'systems' ? SYSTEM_WIDTH : undefined}
        data-workshop-shelf={kind}
        onViewAll={() => onViewAll?.(kind)}
      >
        {#snippet item(entry)}
          {#if kind === 'systems'}
            <SystemCard system={entry} onOpen={onOpenSystem} />
          {:else}
            <RecipeCard
              recipe={entry}
              selected={entry.id === selectedRecipeId}
              {worldClock}
              {onSelect}
            />
          {/if}
        {/snippet}
      </Shelf>
    {/if}
  {/each}
</div>

<style>
  /* One column of shelves that scrolls on its own, inside the page. */
  .workshop {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-4);
    height: 100%;
    min-height: 0;
    overflow-y: auto;
    padding-right: var(--fab-space-2xs);
  }

  .workshop-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-3);
  }

  .workshop-title {
    flex: 1 1 auto;
    margin: 0;
    border: 0;
    font-family: var(--fab-font-serif);
    font-size: 22px;
    font-weight: 600;
  }

  .workshop-header > :global(.workshop-search) {
    flex: 0 1 320px;
    min-width: 0;
  }

  .workshop-key {
    padding: 0 var(--fab-space-chip);
    border: 1px solid var(--fab-border);
    border-radius: 6px;
    font: inherit;
    font-size: 11px;
    color: var(--fab-text-muted);
  }
</style>
