<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the crafting view's own row of active filters, reused by the library and the scope pages, not a primitive for other screens -->
<!--
  ActiveFilterTags is the row of removable tags above a recipe list, one per active filter value,
  with Clear all beside them while more than one thing narrows the list. A removed tag hands focus
  to its neighbour's remove control, or to the host's `[data-chip-remove-fallback]` when it was the
  last, which the chip does before `onRemove` runs.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `tags` | `activeFilterTags`' answer | `[]` | what to draw, a tag with a `label` drawn as that; nothing is drawn while it is empty |
  | `systems` | `{ id, name }[]` | `[]` | the names a system tag reads |
  | `categoryShape` | `categoryTreeShape`'s answer or `null` | `null` | the rows a category tag names, with its system's name while no system is chosen and there are several |
  | `clearable` | boolean | `false` | whether Clear all is offered |

  Callbacks:
  - `onRemove(tag)` — a tag's remove control was pressed.
  - `onClearAll()` — Clear all was pressed.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Button from '../../components/Button.svelte';
  import Chip from '../../components/Chip.svelte';
  import { categoryTagName } from './categoryTreeWords.js';
  import { timeRunLabels } from './timeBandLabels.js';

  let {
    tags = [],
    systems = [],
    categoryShape = null,
    clearable = false,
    onRemove,
    onClearAll,
  } = $props();

  const SHOW_KEYS = Object.freeze({
    craftable: 'FABRICATE.App.Crafting.Filters.Show.Craftable',
    almost: 'FABRICATE.App.Crafting.Filters.Show.Almost',
    favourites: 'FABRICATE.App.Crafting.Filters.Show.Favourites',
  });

  function labelOf(tag) {
    if (tag.label) return tag.label;
    if (tag.kind === 'show') return localize(SHOW_KEYS[tag.id]);
    if (tag.kind === 'system') return systems.find((entry) => entry.id === tag.id)?.name ?? '';
    if (tag.kind === 'category') {
      return categoryTagName(categoryShape?.nodes.get(tag.id), localize, named);
    }
    return timeRunLabels(tag.ids ?? [], localize)[0] ?? '';
  }
  const named = $derived(
    (categoryShape?.sections.length ?? 0) > 1 && !tags.some((tag) => tag.kind === 'system')
  );
  const entries = $derived(
    tags.map((tag) => ({ tag, label: labelOf(tag) })).filter((entry) => entry.label !== '')
  );
</script>

{#if entries.length > 0}
  <ul
    class="crafting-filter-tags"
    aria-label={localize('FABRICATE.App.Crafting.Filters.Tags.Label')}
    data-crafting-filter-tags
  >
    {#each entries as { tag, label } (`${tag.kind}:${tag.id}`)}
      <Chip
        tag="li"
        density="action"
        removable
        removeLabel={localize('FABRICATE.App.Crafting.Filters.Tags.Remove', { label })}
        onRemove={() => onRemove?.(tag)}
        data-crafting-filter-tag={tag.kind}
      >
        {label}
      </Chip>
    {/each}
    {#if clearable}
      <li class="crafting-filter-tags-clear">
        <Button role="ghost" size="24" data-crafting-tags-clear="" onclick={() => onClearAll?.()}>
          {localize('FABRICATE.App.Crafting.Filters.ClearAll')}
        </Button>
      </li>
    {/if}
  </ul>
{/if}

<style>
  .crafting-filter-tags {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .crafting-filter-tags-clear {
    display: inline-flex;
  }
</style>
