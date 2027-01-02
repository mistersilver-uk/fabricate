<!-- Svelte 5 runes mode -->
<!--
  AddRecipesPanel is a collection page's Add recipes popover: "Add to {name}", a search, a tick box
  per recipe the player can name (up to seven, the search reaching the rest), how many recipes the
  collection holds, and Done. A tick adds the recipe and an untick takes it out, each at once.

  Props:
  | prop | contract |
  | --- | --- |
  | `open`, `anchorId` | whether it shows, and the id of the Add recipes button it hangs from |
  | `name` | the collection's name |
  | `summaries` | every recipe the library lists; a redacted teaser is never offered |
  | `memberIds` | the ids the collection holds |
  | `count` | how many of them the listing holds, for the foot |

  Callbacks: `onToggle(id, member)` — a tick (`true`) or an untick; `onClose()`.
-->
<script>
  import Button from '../../components/Button.svelte';
  import Checkbox from '../../components/SelectionCheckbox.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import Popover from '../../components/Popover.svelte';
  import SearchField from '../../components/SearchField.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import { addableRecipes } from '../../../model/recipeCollectionView.js';

  let {
    open = false,
    anchorId = '',
    name = '',
    summaries = [],
    memberIds = [],
    count = 0,
    onToggle = null,
    onClose = null,
  } = $props();

  const t = (key, data) => localize(`FABRICATE.App.Crafting.Collections.${key}`, data);
  let query = $state('');
  const members = $derived(new Set(memberIds));
  const offered = $derived(addableRecipes(summaries, query));

  $effect.pre(() => {
    if (!open) query = '';
  });
</script>

<Popover
  {open}
  {anchorId}
  placement="bottom-start"
  ariaLabel={t('AddTo', { name })}
  onClose={() => onClose?.()}
>
  {#snippet body()}
    <div class="crafting-add-recipes" data-crafting-add-recipes>
      <h3 class="crafting-add-recipes-title">{t('AddTo', { name })}</h3>
      <div class="crafting-add-recipes-search">
        <SearchField
          value={query}
          onChange={(value) => (query = value)}
          placeholder={t('FindRecipe')}
          ariaLabel={t('FindRecipe')}
          inputProps={{ 'data-crafting-add-recipes-search': '' }}
        />
      </div>
      {#if offered.length > 0}
        <div class="crafting-add-recipes-list">
          {#each offered as recipe (recipe.id)}
            {@const tile = resolveCraftingArt(recipe.img)}
            <!-- The row is the label, so the box, the art and the name share one centre line. -->
            <label class="crafting-add-recipes-row">
              <Checkbox
                wrapper="contents"
                checked={members.has(recipe.id)}
                data-crafting-add-recipe={recipe.id}
                onChange={(member) => onToggle?.(recipe.id, member)}
              />
              <Medallion art={tile.art} icon={tile.icon} alt="" size={26} />
              <span class="crafting-add-recipes-name">{recipe.name}</span>
            </label>
          {/each}
        </div>
      {:else}
        <p class="crafting-add-recipes-none" data-crafting-add-recipes-none>{t('NoneNamed')}</p>
      {/if}
      <div class="crafting-add-recipes-foot">
        <span class="crafting-add-recipes-count" aria-live="polite">
          {count === 1 ? t('HoldsOne') : t('Holds', { count })}
        </span>
        <Button size="28" data-crafting-add-recipes-done="" onclick={() => onClose?.()}>
          {localize('FABRICATE.App.Crafting.Scope.Done')}
        </Button>
      </div>
    </div>
  {/snippet}
</Popover>

<style>
  .crafting-add-recipes {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    width: 300px;
    max-width: 100%;
  }

  /* The shared search field grows along a toolbar, so it sits in a box that keeps its height. */
  .crafting-add-recipes-search {
    flex: none;
  }

  .crafting-add-recipes-title {
    margin: 0;
    border: 0;
    font-size: 13px;
    font-weight: 600;
  }

  .crafting-add-recipes-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .crafting-add-recipes-row {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
    min-height: 36px;
    cursor: pointer;
  }

  .crafting-add-recipes-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    font-weight: 600;
  }

  .crafting-add-recipes-none,
  .crafting-add-recipes-count {
    margin: 0;
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .crafting-add-recipes-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }
</style>
