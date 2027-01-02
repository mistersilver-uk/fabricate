<!-- Svelte 5 runes mode -->
<!--
  CollectionPage is one collection's scope page: `ScopeScreen` headed by the collection's tile,
  name, note and "X of Y craftable", with Add recipes, "Shop for N recipes" and the edit pencil,
  over its recipes in the order the player set. Up and down buttons and a remove button on each row
  change it; a user who may not edit the character sees none of them, nor Add recipes or the pencil.

  Props: those of `ScopeScreen`, less its title, header, sorts and empty wording, and `collection`
  (the display collection), `held` (its listed summaries, in its order) and `shoppingIds`.

  Callbacks: `onEdit()` the pencil, and `onShop(ids)` "Shop for", with the ids it adds.
-->
<script>
  import Button from '../../components/Button.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { collectionFacts } from '../../../model/recipeCollectionView.js';
  import AddRecipesPanel from './AddRecipesPanel.svelte';
  import ScopeScreen from './ScopeScreen.svelte';

  let {
    store,
    collection,
    held = [],
    summaries = [],
    shoppingIds = [],
    onEdit = null,
    onShop = null,
    ...rest
  } = $props();

  const t = (key, data) => localize(`FABRICATE.App.Crafting.Collections.${key}`, data);
  const uid = $props.id();
  const addId = `${uid}-add`;
  let adding = $state(false);
  const collections = $derived(store.collections);
  const canEdit = $derived(collections.canEdit !== false);
  const facts = $derived(collectionFacts(held, shoppingIds));
  const summary = $derived(
    [
      collection.note,
      facts.total > 0 ? t('Craftable', { craftable: facts.craftable, total: facts.total }) : '',
    ]
      .filter(Boolean)
      .join(' ')
  );
</script>

<ScopeScreen
  {store}
  {held}
  {summaries}
  {...rest}
  title={collection.name}
  sorts={['manual', 'name', 'craftable', 'favourites', 'shortest']}
  reorderable={canEdit}
  emptyIcon="fas fa-bookmark"
  emptyTitle={t('EmptyTitle')}
  emptyHint={t('EmptyHint')}
  onMove={(id, step) =>
    collections.move(
      collection.id,
      id,
      held.map((item) => item.id),
      step
    )}
  onRemove={canEdit ? (id) => collections.changeRecipes(collection.id, { remove: [id] }) : null}
  removeLabel={(recipe) => t('Remove', { recipe: recipe.name, name: collection.name })}
  {header}
>
  {#if canEdit}
    <Button
      icon="fas fa-plus"
      data-crafting-collection-add-empty=""
      data-crafting-scope-remove-fallback=""
      onclick={() => (adding = true)}
    >
      {t('AddRecipes')}
    </Button>
  {/if}
</ScopeScreen>

{#snippet header()}
  <div class="crafting-collection-head" data-crafting-collection={collection.id}>
    <Medallion icon={collection.icon} tint={collection.colour} size={38} />
    <div class="crafting-collection-head-text">
      <h2 class="crafting-scope-title crafting-collection-title">{collection.name}</h2>
      {#if summary}<p class="crafting-collection-summary">{summary}</p>{/if}
    </div>
    {#if canEdit}
      <IconButton
        icon="fas fa-pen"
        ariaLabel={t('EditTitle')}
        data-crafting-collection-edit=""
        onclick={() => onEdit?.()}
      />
    {/if}
  </div>
  <div class="crafting-collection-actions">
    {#if canEdit}
      <Button
        id={addId}
        size="28"
        icon="fas fa-plus"
        aria-haspopup="dialog"
        aria-expanded={adding}
        data-crafting-collection-add=""
        data-crafting-scope-remove-fallback=""
        onclick={() => (adding = !adding)}
      >
        {t('AddRecipes')}
      </Button>
    {/if}
    {#if facts.toShop.length > 0}
      <Button
        size="28"
        icon="fas fa-cart-plus"
        data-crafting-collection-shop=""
        onclick={() => onShop?.(facts.toShop)}
      >
        {facts.toShop.length === 1 ? t('ShopOne') : t('Shop', { count: facts.toShop.length })}
      </Button>
    {/if}
  </div>
{/snippet}

<AddRecipesPanel
  open={adding && canEdit}
  anchorId={addId}
  name={collection.name}
  {summaries}
  memberIds={collection.recipeIds}
  count={held.length}
  onToggle={(id, member) =>
    collections.changeRecipes(collection.id, member ? { add: [id] } : { remove: [id] })}
  onClose={() => (adding = false)}
/>

<style>
  .crafting-collection-head {
    display: flex;
    align-items: flex-start;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .crafting-collection-head-text {
    flex: 1 1 auto;
    min-width: 0;
  }

  .crafting-collection-title {
    margin: 0;
    border: 0;
    font-family: var(--fab-font-serif);
    font-size: 18px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .crafting-collection-summary {
    margin: 0;
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .crafting-collection-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }
</style>
