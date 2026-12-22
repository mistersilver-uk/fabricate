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
  import Well from '../../components/Well.svelte';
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
  subtitle={t('Subtitle', { actor: actorName, recipe: recipeName })}
  closeLabel={t('Close')}
  scrim="dim"
  trapFocus
  dialogProps={{
    'aria-label': t('Dialog', { kind: kindLabel, name }),
    'data-item-details': details ? host.openKey : undefined,
  }}
  onClose={() => host.close()}
  {body}
  footer={host.sheet ? footer : undefined}
/>

{#snippet body()}
  <div class="item-details">
    <header class="item-details-head">
      <Medallion art={artwork.art} icon={artwork.icon} alt="" size={40} />
      <div class="item-details-identity">
        <h4 class="item-details-name">{name}</h4>
        <div class="item-details-chips">
          {#if veiled}
            <Chip tone="info">{t('Undiscovered')}</Chip>
          {:else}
            {#if owned !== null && owned !== undefined}
              <span class="item-details-owned" data-item-details-owned>
                {owned > 0 ? t('Owned', { count: owned }) : t('NoneOwned')}
              </span>
            {/if}
            {#if details?.discovered}<Chip tone="positive">{t('Discovered')}</Chip>{/if}
            <Chip tone="neutral">{t(kind === 'tool' ? 'ChipTool' : 'ChipComponent')}</Chip>
            {#each tags as tag (tag)}<Chip tone="neutral">{tag}</Chip>{/each}
          {/if}
        </div>
      </div>
    </header>

    {#if lines.length > 0 || noDescription}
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
        {#if noDescription}
          <p>{t('NoDescription')}</p>
        {:else}
          {#each lines as line, index (index)}<p>{line}</p>{/each}
        {/if}
      </div>
    {/if}

    {#if context}
      <Well label={context.head} data-item-details-context>
        <div class="item-details-row" class:is-short={!context.row.good}>
          <i
            class={[
              'item-details-glyph',
              context.row.good ? 'fas fa-circle-check' : 'fas fa-triangle-exclamation',
            ]}
            aria-hidden="true"
          ></i>
          <span class="item-details-row-name">{context.row.name}</span>
          {#if context.row.detail}
            <span class="item-details-row-detail">{context.row.detail}</span>
          {/if}
          {#if context.row.qty}
            <span class="item-details-row-qty">{context.row.qty}</span>
          {/if}
        </div>
      </Well>
    {/if}
  </div>
{/snippet}

{#snippet footer()}
  <Button role="primary" data-item-details-sheet="" onclick={() => host.showSheet()}>
    <i class="fas fa-up-right-from-square" aria-hidden="true"></i>
    <span>{t('OpenSheet')}</span>
  </Button>
{/snippet}

<style>
  .item-details {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  .item-details-head {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .item-details-identity {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
    min-width: 0;
  }

  .item-details-name {
    margin: 0;
    font-size: 18px;
    overflow-wrap: anywhere;
  }

  .item-details-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .item-details-owned {
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .item-details-description {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    max-height: 40vh;
    overflow-y: auto;
    font-size: 13px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
    overflow-wrap: anywhere;
  }

  .item-details-description p {
    margin: 0;
  }

  .item-details-row {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .item-details-glyph {
    flex: 0 0 auto;
    color: var(--fab-success-strong);
  }

  .item-details-row.is-short .item-details-glyph {
    color: var(--fab-danger-text);
  }

  .item-details-row-name {
    flex: 1 1 auto;
    min-width: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .item-details-row-detail,
  .item-details-row-qty {
    flex: 0 0 auto;
    font-size: 12px;
    color: var(--fab-text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
