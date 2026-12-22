<!-- Svelte 5 runes mode -->
<!--
  OutcomeTierTable adapts a routed-by-check recipe's tiers onto the shared `OutcomeLadder`: one row
  per distinct result, its merged tier names joined and each award a yield chip. The builder collapses
  tiers that award the same, so a row's `ids` may hold several, and `reachedId`, a successful
  roll's recorded outcome, marks the row it was merged into. Crafting tiers carry no band.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import Kicker from '../../../components/Kicker.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import OutcomeLadder from '../../../components/OutcomeLadder.svelte';
  import { detailsOpener, getItemDetailsHost, resultSource } from '../itemDetailsContext.js';

  let { tiers = [], reachedId = null } = $props();

  const host = getItemDetailsHost();

  /** One award as a chip: an item's count, a reward's own amount, a choice group's members. */
  function awardRow(item, tierName) {
    const group = item?.kind === 'group';
    const quantity = group ? null : (item?.amountText ?? `×${item?.qty ?? 1}`);
    const opener = detailsOpener(host, item?.detailsKey, {
      name: item?.name ?? '',
      state: quantity ?? '',
      source: () => resultSource({ tier: tierName, amount: quantity ?? '' }),
    });
    return {
      name: item?.name,
      id: item?.detailsKey || '',
      ...resolveCraftingArt(item?.img, item?.glyph),
      quantity,
      detail: group ? (item.members ?? []).map((member) => member.name).join(' · ') : '',
      props: { 'data-award-kind': item?.kind ?? 'component' },
      openLabel: opener?.label ?? '',
      openKey: opener ? item.detailsKey : '',
      open: opener?.open,
    };
  }

  /** Keys each yield by its entry, so an unveiled yield keeps focus; a repeat takes its position. */
  function uniqueIds(yields) {
    const seen = [];
    return yields.map((item, index) => {
      const id = item.id && !seen.includes(item.id) ? item.id : `${item.id || 'award'}#${index}`;
      seen.push(id);
      return { ...item, id };
    });
  }

  const rows = $derived(
    (Array.isArray(tiers) ? tiers : []).map((tier) => ({
      id: tier.id,
      ids: tier.ids,
      name: (tier.names ?? []).join(', '),
      fail: !tier.success,
      props: { 'data-tier-success': tier.success ? 'true' : 'false' },
      yields: uniqueIds(
        (tier.awardedResults ?? []).map((item) => awardRow(item, (tier.names ?? []).join(', ')))
      ),
    }))
  );
</script>

<section class="crafting-tiers" data-recipe-section="outcome-tiers">
  <Kicker as="p">
    {localize('FABRICATE.App.Crafting.Detail.OutcomesTitle')}
  </Kicker>
  {#if rows.length > 0}
    <OutcomeLadder
      tiers={rows}
      emptyTierText={localize('FABRICATE.App.Crafting.Detail.TierNoAward')}
      {reachedId}
      onYield={(item) => item.open?.()}
      reachedLabel={localize('FABRICATE.App.Crafting.Detail.YourRoll')}
      successLabel={localize('FABRICATE.Check.Evidence.Success')}
      failureLabel={localize('FABRICATE.Check.Evidence.Failure')}
    />
  {:else}
    <EmptyState note hint={localize('FABRICATE.App.Crafting.Detail.NoOutcomes')} />
  {/if}
</section>

<style>
  .crafting-tiers {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }
</style>
