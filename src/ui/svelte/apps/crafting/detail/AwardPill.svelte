<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the Medallion member and two text runs, shared by the crafting detail's two award lists rather than offered as a vocabulary member -->
<!--
  AwardPill is one awarded output in the crafting detail: its art, or a currency or
  knowledge reward's glyph, its name, and its amount, which a reward states itself and an item
  reads as `×qty`. The detail's output list and the roll result render it, as `variant` `output`
  or `roll`, which sets the pill's size and keeps each host's classes; the outcome tiers draw the
  shared ladder's rows.
-->
<script>
  import Chip from '../../../components/Chip.svelte';
  import Medallion from '../../../components/Medallion.svelte';
  import DetailsButton from '../../../components/DetailsButton.svelte';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { detailsOpener, getItemDetailsHost, resultSource } from '../itemDetailsContext.js';

  // Each class is spelled whole, so a selector naming one finds it in the source.
  const VARIANTS = Object.freeze({
    output: {
      base: 'crafting-io-output',
      name: 'crafting-io-output-name',
      qty: 'crafting-io-output-qty',
    },
  });

  // `choice` marks an alternative the player picks among, which the details modal says.
  let { item, variant = 'output', choice = false } = $props();

  const host = getItemDetailsHost();

  const shape = $derived(VARIANTS[variant] ?? VARIANTS.output);
  const kind = $derived(item?.kind ?? 'component');
  const amount = $derived(item?.amountText ?? `×${item?.qty ?? 1}`);
  const hasAmount = $derived(item?.amountText != null || item?.qty != null);
  const artwork = $derived(resolveCraftingArt(item?.img, item?.glyph));
  const opener = $derived(
    detailsOpener(host, item?.detailsKey, {
      name: item?.name ?? '',
      state: amount,
      source: () => resultSource({ choice, amount, noCheck: host?.noCheck }),
    })
  );
</script>

{#snippet identity()}
  <Medallion art={artwork.art} icon={artwork.icon} alt="" size={30} />
  <span class={shape.name}>{item?.name}</span>
{/snippet}

{#if variant === 'roll'}
  <Chip tag="li" title={item?.name} data-award-kind={kind}>
    <!-- ratchet-exempt(design-system): a 14px inline mark inside a 20px text pill, not a record tile; the art ladder's 22 would grow every pill -->
    <Medallion art={artwork.art} icon={artwork.icon} alt="" size={14} />
    {item?.name}
    {#if hasAmount}<span class="crafting-roll-award-qty">{amount}</span>{/if}
  </Chip>
{:else}
  <li class={shape.base} data-award-kind={kind} data-io-output={kind}>
    {#if opener}
      <DetailsButton
        stretch
        label={opener.label}
        onclick={opener.open}
        data-details-key={item.detailsKey}
      >
        {@render identity()}
      </DetailsButton>
    {:else}
      {@render identity()}
    {/if}
    <span class={shape.qty}>{amount}</span>
  </li>
{/if}

<style>
  /* The output pill draws no box: its group's Well is the only container, and the roll pill is a single line. */
  .crafting-io-output {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-io-output-name {
    font-size: 13px;
  }

  .crafting-io-output-qty,
  .crafting-roll-award-qty {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    color: var(--fab-text-muted);
  }
</style>
