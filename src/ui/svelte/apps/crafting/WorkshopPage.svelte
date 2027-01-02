<!-- Svelte 5 runes mode -->
<!--
  WorkshopPage is the Crafting tab's landing page: "{Name}'s workshop", a field to find any recipe,
  and one sideways shelf per set of recipes the character has. A shelf is drawn only when it holds
  items, holds at most 12 of them, and says how many it has in View all. It is prop-driven; the
  host opens what View all and the search name.

  Props:
  | prop | contract |
  | --- | --- |
  | `name` | the character's name; the title uses its first word, the whole name when that word is "The", or reads "Your workshop" with none |
  | `shelves` | `workshopShelves`' answer: `systems`, `shopping`, `favourites`, `craftable`, `almost`, `crafted` and `newly` |
  | `selectedRecipeId` | the open recipe |
  | `browse` | the snippet that draws the Browse button, shown only where the column is a drawer; it sits right of the search field |

  Callbacks:
  - `onSearch(query)` — the first text committed in "Find any recipe"; the host opens Search results.
    A keystroke inside an input method's composition commits nothing until the composition ends.
  - `onViewAll(shelf)` — a shelf's View all, by `newly`, `shopping`, `systems`, `favourites`,
    `craftable`, `almost` or `crafted`.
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
    browse = null,
    onSearch = null,
    onViewAll = null,
    onOpenSystem = null,
    onSelect = null,
  } = $props();

  const SYSTEM_WIDTH = 300;
  // The first word names a character, unless it is only an article: "The Warden" is not "The's".
  const first = $derived.by(() => {
    const full = String(name ?? '').trim();
    const word = full.split(/\s+/)[0] ?? '';
    return /^the$/i.test(word) ? full : word;
  });
  const title = $derived(
    first
      ? localize('FABRICATE.App.Crafting.Workshop.Title', { name: first })
      : localize('FABRICATE.App.Crafting.Workshop.TitleUnnamed')
  );

  function commit(value) {
    if (String(value).trim() !== '') onSearch?.(value);
  }

  // The shelves in the prototype's order.
  const KINDS = ['newly', 'shopping', 'systems', 'favourites', 'craftable', 'almost', 'crafted'];
  const TITLES = {
    newly: 'FABRICATE.App.Crafting.Workshop.Newly.Title',
    shopping: 'FABRICATE.App.Crafting.Workshop.Shopping.Title',
    systems: 'FABRICATE.App.Crafting.Workshop.Systems.Title',
    favourites: 'FABRICATE.App.Crafting.Workshop.Favourites.Title',
    craftable: 'FABRICATE.App.Crafting.Workshop.Craftable.Title',
    almost: 'FABRICATE.App.Crafting.Workshop.Almost.Title',
    crafted: 'FABRICATE.App.Crafting.Workshop.Crafted.Title',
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
      class="workshop-search"
      value=""
      onChange={(value, event) => {
        if (!event?.isComposing) commit(value);
      }}
      inputProps={{ oncompositionend: (event) => commit(event.currentTarget.value) }}
      placeholder={localize('FABRICATE.App.Crafting.Workshop.SearchPlaceholder')}
      ariaLabel={localize('FABRICATE.App.Crafting.Workshop.SearchPlaceholder')}
    >
      {#snippet countLabel()}
        <kbd class="workshop-key" aria-hidden="true">/</kbd>
      {/snippet}
    </SearchField>
    {#if browse}{@render browse()}{/if}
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
            <RecipeCard recipe={entry} selected={entry.id === selectedRecipeId} {onSelect} />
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
    box-sizing: border-box;
    height: 100%;
    min-height: 0;
    overflow-y: auto;
    padding: var(--fab-space-4);
  }

  .workshop-header {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
  }

  /* The title keeps its width while the search field takes what is left, so they share one row. */
  .workshop-title {
    flex: 0 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
    margin: 0;
    margin-inline-end: auto;
    border: 0;
    font-family: var(--fab-font-serif);
    font-size: 22px;
    font-weight: 600;
  }

  .workshop-header > :global(.workshop-search) {
    flex: 1 1 180px;
    max-width: 320px;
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
