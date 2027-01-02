<!-- Authored outcome bands preview possible yields, never confirmed historical awards. -->
<!--
  `reachedId` marks the first tier whose `ids` (else its `id`) contain it with a `reachedLabel` pill;
  a tier with `bare: true` and no yields draws its heading alone, with no empty sentence;
  a tier with `reached: true` is marked too, so a caller marks one tier per end kind by row, and its
  `reachedName` names that pill for a screen reader. A tier's key carries its end kind.
  A band is optional, a bare mono figure. `successLabel`/`failureLabel` name each tier's status
  glyph for a screen reader. Each yield is a wrapping chip led by its 14px picture where
  `resolveCraftingArt` finds art, else its 9px glyph; a long name wraps and is never cut. Each tier, its band, its pill and each yield
  take per-item `props`; the root takes `class` and a rest spread. A caller may pass `yieldRow(item)`
  to draw each yield as its own row, as the recipe Preview's ListRow cards, in place of the chip; the
  yields then lay out as short cards in a column grid, or with `stacked` as one row each. A caller may pass `onYield(item, event)`: a
  yield that also carries an `openLabel`, its already-localized accessible name, is drawn as a
  `DetailsButton` inside its chip and calls it on a press; any other yield stays plain.
-->
<script>
  import { essenceTintStyle } from '../util/essenceTint.js';
  import { resolveCraftingArt } from '../util/craftingArtResolution.js';
  import Chip from './Chip.svelte';
  import DetailsButton from './DetailsButton.svelte';
  import Kicker from './Kicker.svelte';
  import Medallion from './Medallion.svelte';

  let {
    tiers = [],
    emptyTierText = '',
    label = '',
    hint = '',
    reachedId = null,
    reachedLabel = '',
    successLabel = '',
    failureLabel = '',
    yieldRow = undefined,
    stacked = false,
    onYield = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  const uid = $props.id();
  const tierIds = (tier) => (Array.isArray(tier.ids) && tier.ids.length > 0 ? tier.ids : [tier.id]);
  const reachedIndex = $derived(
    reachedId == null ? -1 : tiers.findIndex((tier) => tierIds(tier).includes(reachedId))
  );
  const markOf = (item) =>
    resolveCraftingArt(item.art ?? item.img ?? '', item.icon || 'fas fa-box');
</script>

{#snippet yieldFace(item, mark)}
  <span class="fab-outcome-yield-head">
    {#if mark.art}
      <!-- ratchet-exempt(design-system): a 14px inline mark inside a 24px yield chip, not a record tile; the art ladder's 22 would grow every chip -->
      <Medallion art={mark.art} icon={mark.icon} alt="" size={14} />
    {:else}
      <i
        class={['fab-outcome-yield-glyph', mark.icon]}
        style={essenceTintStyle(item.tint, '--fab-outcome-yield-tint')}
        aria-hidden="true"
      ></i>
    {/if}
    <span class="fab-outcome-yield-name" title={item.name}>{item.name}</span>
  </span>
  {#if item.quantity != null}<span class="fab-outcome-yield-quantity">{item.quantity}</span>{/if}
{/snippet}

<section class={['fab-outcome-ladder', extraClass]} {...rest} data-outcome-ladder>
  {#if label || hint}
    <header class="fab-outcome-heading">
      {#if label}<Kicker as="span">{label}</Kicker>{/if}
      {#if hint}<span class="fab-outcome-hint">{hint}</span>{/if}
    </header>
  {/if}
  <div class="fab-outcome-tiers">
    {#each tiers as tier, index (`${tier.fail === true}:${tier.id || `${tier.name}-${index}`}`)}
      {@const isReached = tier.reached === true || index === reachedIndex}
      {@const status = tier.fail ? failureLabel : successLabel}
      <article
        {...tier.props}
        class="fab-outcome-tier"
        class:is-failure={tier.fail === true}
        class:is-reached={isReached}
        data-outcome-tier={tier.id || index}
        data-outcome-rolled={isReached ? 'true' : undefined}
        aria-labelledby="{uid}-tier-{index}"
      >
        <header class="fab-outcome-tier-heading">
          <i
            class={[
              'fab-outcome-tier-glyph',
              tier.fail ? 'fas fa-circle-xmark' : 'fas fa-circle-check',
            ]}
            aria-hidden="true"
          ></i>
          {#if status}<span class="visually-hidden" data-outcome-status>{status}</span>{/if}
          <span class="fab-outcome-tier-name" id="{uid}-tier-{index}">{tier.name}</span>
          {#if isReached}
            <!-- ratchet-exempt(design-system): per-item props carry the caller's data-* hook onto the pill -->
            <Chip
              {...tier.reachedProps}
              density="list"
              tone="accent"
              icon="fas fa-circle"
              ariaLabel={tier.reachedName ?? ''}
              data-outcome-reached>{reachedLabel}</Chip
            >
          {/if}
          {#if tier.band}
            <span
              {...tier.bandProps}
              class="fab-outcome-band"
              data-outcome-band={tier.fail ? 'danger' : 'neutral'}>{tier.band}</span
            >
          {/if}
        </header>
        {#if !tier.bare || (tier.yields?.length ?? 0) > 0}
          <ul
            class="fab-outcome-yields"
            class:is-rows={Boolean(yieldRow)}
            class:is-stacked={Boolean(yieldRow) && stacked}
          >
            {#each tier.yields ?? [] as item, itemIndex (item.id || `${item.name}-${itemIndex}`)}
              {@const mark = markOf(item)}
              {#if yieldRow}
                <li class="fab-outcome-yield-item">{@render yieldRow(item)}</li>
              {:else}
                <li class="fab-outcome-yield-item">
                  <span
                    {...item.props}
                    class="fab-outcome-yield"
                    class:is-group={Boolean(item.detail)}
                    data-outcome-yield
                  >
                    {#if onYield && item.openLabel}
                      <DetailsButton
                        stretch
                        label={item.openLabel}
                        onclick={(event) => onYield(item, event)}
                        data-details-key={item.openKey || undefined}
                      >
                        {@render yieldFace(item, mark)}
                      </DetailsButton>
                    {:else}
                      {@render yieldFace(item, mark)}
                    {/if}
                    {#if item.detail}<span class="fab-outcome-yield-detail">{item.detail}</span
                      >{/if}
                  </span>
                </li>
              {/if}
            {:else}
              <li class="fab-outcome-empty" data-outcome-empty>
                {tier.emptyText || emptyTierText}
              </li>
            {/each}
          </ul>
        {/if}
      </article>
    {/each}
  </div>
</section>

<style>
  .fab-outcome-ladder,
  .fab-outcome-tiers {
    display: grid;
    gap: var(--fab-space-2);
  }

  .fab-outcome-heading {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-2);
  }

  .fab-outcome-hint {
    color: var(--fab-text-muted);
    font-size: 10.5px;
    line-height: 1.5;
  }

  .fab-outcome-empty {
    color: var(--fab-text-secondary);
    font-size: 10px;
  }

  .fab-outcome-tier {
    overflow: hidden;
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-2);
  }

  .fab-outcome-tier.is-failure {
    border-color: var(--fab-danger-border);
  }

  /* Two signals, never colour alone: the accent edge and the pill. */
  .fab-outcome-tier.is-reached {
    border-color: var(--fab-accent-border);
  }

  .fab-outcome-tier-heading {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    padding: var(--fab-space-1) var(--fab-space-2);
    border-bottom: 1px solid var(--fab-border);
    background: var(--fab-success-soft);
    color: var(--fab-success-text);
  }

  .is-failure .fab-outcome-tier-heading {
    background: var(--fab-danger-soft);
    color: var(--fab-danger-text);
  }

  .fab-outcome-tier-glyph {
    flex: 0 0 auto;
    font-size: 10px;
  }

  .fab-outcome-tier-name {
    min-width: 0;
    flex: 1 1 auto;
    font-size: 11px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .fab-outcome-band {
    flex: 0 0 auto;
    color: var(--fab-text-secondary);
    font-family: var(--fab-font-mono);
    font-size: 10px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .is-failure .fab-outcome-band {
    color: var(--fab-danger-text);
  }

  .fab-outcome-yields {
    margin: 0;
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-1);
    padding: var(--fab-space-2);
  }

  /* Row yields are short cards in columns, as the journal's stage cards draw theirs, so one yield is not a full-width row. */
  .fab-outcome-yields.is-rows {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    min-width: 0;
  }

  /* Stacked, each row takes the tier's full width, a space apart. */
  .fab-outcome-yields.is-stacked {
    display: flex;
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;
    gap: var(--fab-space-2);
  }

  .fab-outcome-yield-item {
    min-width: 0;
    max-width: 100%;
  }

  /* A group's members wrap at whitespace, so the chip grows rather than hiding an offered reward; an
     amount that does not fit beside its name takes the next line rather than squeezing the name. */
  .fab-outcome-yield {
    position: relative;
    box-sizing: border-box;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--fab-space-chip);
    max-width: 100%;
    min-width: 0;
    min-height: 24px;
    padding: var(--fab-space-2xs) var(--fab-space-2);
    border: 1px solid var(--fab-border);
    border-radius: 6px;
    background: var(--fab-surface-soft);
    color: var(--fab-text-secondary);
    font-size: 10.5px;
    font-weight: 500;
  }

  /* The picture and the name stay one line's start, so a wrapped name keeps its picture beside it. */
  .fab-outcome-yield-head {
    display: inline-flex;
    flex: 0 1 auto;
    align-items: baseline;
    gap: var(--fab-space-chip);
    min-width: 0;
  }

  .fab-outcome-yield-head > :global(.fab-medallion),
  .fab-outcome-yield-glyph {
    align-self: center;
  }

  /* An openable yield's button carries the chip's own gap and wrap, so the chip reads as it did, and
     not Foundry's 2em button floor, which stood it taller than a chip that opens nothing. */
  .fab-outcome-yield > :global(.fab-details-button) {
    flex-wrap: wrap;
    gap: 0 var(--fab-space-chip);
    min-height: 0;
  }

  .fab-outcome-yield-glyph {
    flex: 0 0 auto;
    color: var(--fab-outcome-yield-tint, var(--fab-accent));
    font-size: 9px;
  }

  /* A long name wraps at whitespace, breaking a word only where it alone outgrows the chip, so the
     yield is read whole beside its amount rather than cut to a letter. */
  .fab-outcome-yield-name {
    min-width: 0;
    overflow-wrap: break-word;
  }

  /* The 24px chip's content height, so a baseline-aligned one-line chip still centres its text. */
  .fab-outcome-yield-name {
    line-height: 18px;
  }

  .fab-outcome-yield.is-group .fab-outcome-yield-name {
    font-weight: 600;
  }

  .fab-outcome-yield-quantity {
    flex: 0 1 auto;
    min-width: 0;
    overflow-wrap: break-word;
    font-family: var(--fab-font-mono);
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }

  /* A zero basis leaves the group's name its full width; the members wrap in what remains of its
     line, or take the next line under a name that fills it. */
  .fab-outcome-yield-detail {
    flex: 1 1 0;
    min-width: 0;
    overflow-wrap: break-word;
  }
</style>
