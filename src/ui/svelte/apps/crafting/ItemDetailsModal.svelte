<!-- Svelte 5 runes mode -->
<!--
  ItemDetailsModal reads one item-details entry of the selected recipe, held open by
  `ItemDetailsProvider`: the item's art and name, what the actor owns, its chips, its description, and
  the part the pressed row plays in the craft. A veiled entry shows only its stand-in and its hint.
  Opening the Item sheet closes this dialog first, and Modal returns focus to the row that opened it.
-->
<script>
  import Modal from '../../components/Modal.svelte';
  import Button from '../../components/Button.svelte';
  import Chip from '../../components/Chip.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import PlayerDetailHeader from '../PlayerDetailHeader.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import { contextSection } from './itemDetailsContext.js';

  let { host, actorName = '', recipeName = '' } = $props();

  const KEY = 'FABRICATE.App.Crafting.ItemDetails.';
  const t = (name, data) => localize(`${KEY}${name}`, data);

  const details = $derived(host.details);
  const open = $derived(Boolean(details));
  const kind = $derived(details?.kind ?? 'result');
  const veiled = $derived(details?.veiled === true);
  const discovered = $derived(!veiled && details?.discovered === true);
  const kindLabel = $derived(
    t(kind === 'tool' ? 'KindTool' : kind === 'ingredient' ? 'KindIngredient' : 'KindResult')
  );
  const name = $derived(String(details?.name ?? ''));
  const artwork = $derived(
    veiled
      ? { art: '', icon: 'fa-solid fa-question' }
      : resolveCraftingArt(details?.img, 'fa-solid fa-cube')
  );
  const tags = $derived(Array.isArray(details?.tags) ? details.tags : []);
  const owned = $derived(details?.owned);
  const mode = $derived(details?.description?.mode ?? 'none');
  const paragraphs = $derived(
    Array.isArray(details?.description?.paragraphs) ? details.description.paragraphs : []
  );
  // A veiled entry reads its hint; Component mode with nothing to read says so; None says nothing.
  const lines = $derived(
    veiled ? [String(details?.hint ?? '').trim() || t('VeiledFallback')] : paragraphs
  );
  const noDescription = $derived(!veiled && mode === 'component' && paragraphs.length === 0);
  const context = $derived(open ? contextSection(host.source, details) : null);

  // Reconciled against the selected recipe on every render, so a reload that drops the key closes it.
  $effect(() => {
    void host.details;
    host.reconcile();
  });
</script>

<Modal
  {open}
  title={kindLabel}
  subtitle={actorName ? t('Subtitle', { actor: actorName, recipe: recipeName }) : recipeName}
  closeLabel={t('Close')}
  scrim="dim"
  size="sm"
  trapFocus
  dialogProps={{
    'aria-label': t('Dialog', { kind: kindLabel, name }),
    'data-item-details': details ? host.openKey : undefined,
    'data-item-details-veiled': veiled ? 'true' : undefined,
    'data-item-details-discovered': discovered ? 'true' : undefined,
  }}
  onClose={() => host.close()}
  {body}
  footer={host.findable || host.sheet ? footer : undefined}
/>

{#snippet body()}
  <div class="item-details">
    <PlayerDetailHeader
      class="item-details-head"
      {name}
      headingLevel={4}
      art={artwork.art}
      icon={artwork.icon}
      {meta}
      {chips}
    />

    {#if lines.length > 0 || noDescription}
      {#if noDescription}
        <div
          class="item-details-description"
          role="region"
          aria-label={t('DescriptionLabel')}
          data-item-details-description
          data-item-details-empty="true"
        >
          <p>{t('NoDescription')}</p>
        </div>
      {:else}
        <!-- A long description scrolls, so its region takes a Tab stop for the keyboard to reach it. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class="item-details-description"
          role="region"
          tabindex="0"
          data-keyboard-focus="true"
          aria-label={t('DescriptionLabel')}
          data-item-details-description
        >
          {#each lines as line, index (index)}<p>{line}</p>{/each}
        </div>
      {/if}
    {/if}

    {#if context}
      <div
        class="item-details-context"
        data-item-details-context
        data-tone={context.row.good ? 'good' : 'short'}
        data-context={context.kind}
      >
        <Kicker as="p">{context.head}</Kicker>
        <ListRow
          name={context.row.name}
          detail={context.row.detail}
          quantity={context.row.qty || null}
          tone={context.row.good ? 'neutral' : 'danger'}
          detailAlign="end"
          truncateName
        >
          {#snippet leading()}
            <Medallion
              icon={context.row.good ? 'fas fa-circle-check' : 'fas fa-triangle-exclamation'}
              ink={context.row.good ? 'success' : 'danger'}
              alt=""
              size={22}
            />
          {/snippet}
        </ListRow>
      </div>
    {/if}
  </div>
{/snippet}

{#snippet meta()}
  {#if !veiled && owned !== null && owned !== undefined}
    <span class="item-details-owned" data-item-details-owned>
      {owned > 0 ? t('Owned', { count: owned }) : t('NoneOwned')}
    </span>
  {/if}
{/snippet}

{#snippet chips()}
  {#if veiled}
    <Chip tone="info">{t('Undiscovered')}</Chip>
  {:else}
    {#if discovered}<Chip tone="positive">{t('Discovered')}</Chip>{/if}
    <Chip tone="subtle">{t(kind === 'tool' ? 'ChipTool' : 'ChipComponent')}</Chip>
    {#each tags as tag (tag)}<Chip tone="neutral">{tag}</Chip>{/each}
  {/if}
{/snippet}

{#snippet footer()}
  {#if host.findable}
    <Button
      icon="fas fa-magnifying-glass"
      class="item-details-find"
      title={t('FindRecipes', { name })}
      data-item-details-find=""
      onclick={() => host.find()}
    >
      <span class="item-details-find-label">{t('FindRecipes', { name })}</span>
    </Button>
  {/if}
  {#if host.sheet}
    <Button role="ghost" data-item-details-sheet="" onclick={() => host.showSheet()}>
      <i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>
      <span>{t('OpenSheet')}</span>
    </Button>
  {/if}
{/snippet}

<style>
  .item-details {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  /* A long name ends in an ellipsis on one line, and its full text is the button's tooltip. */
  :global(.fabricate-button.item-details-find) {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
  }

  .item-details-find-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item-details-owned {
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .item-details-description {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    max-height: 240px;
    overflow-y: auto;
    font-size: 13px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
    overflow-wrap: anywhere;
  }

  .item-details-description p {
    margin: 0;
  }

  .item-details-context {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }
</style>
