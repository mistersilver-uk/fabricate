<!-- Svelte 5 runes mode -->
<!--
  OutcomeTierTable adapts a routed-by-check recipe's tiers onto the shared `OutcomeLadder`, in an
  Outcomes card: one coloured header per distinct result, its merged tier names joined, over the
  results as full rows.
  The builder collapses tiers that award the same, so a row's `ids` may hold several, and
  `reachedId`, a successful roll's recorded outcome, marks the row it was merged into.
  Crafting tiers carry no band.
  A list that is `null` draws nothing, the caller having none to show; an empty list says so.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import EmptyState from '../../../components/EmptyState.svelte';
  import OutcomeLadder from '../../../components/OutcomeLadder.svelte';
  import IoSection from './IoSection.svelte';
  import ResultItem from './ResultItem.svelte';

  let { tiers = [], reachedId = null } = $props();

  /** Keys each yield by its entry, so an unveiled yield keeps focus; a repeat takes its position. */
  function uniqueIds(yields) {
    const seen = [];
    return yields.map((item, index) => {
      const id = item.id && !seen.includes(item.id) ? item.id : `${item.id || 'award'}#${index}`;
      seen.push(id);
      return { ...item, id };
    });
  }

  function yieldOf(item, tierName, only) {
    return { id: item?.detailsKey || '', name: item?.name, result: item, tier: tierName, only };
  }

  const rows = $derived(
    (Array.isArray(tiers) ? tiers : []).map((tier) => {
      const name = (tier.names ?? []).join(', ');
      const awards = tier.awardedResults ?? [];
      return {
        id: tier.id,
        ids: tier.ids,
        name,
        fail: !tier.success,
        props: { 'data-tier-success': tier.success ? 'true' : 'false' },
        yields: uniqueIds(awards.map((item) => yieldOf(item, name, awards.length === 1))),
      };
    })
  );
</script>

{#snippet yieldRow(item)}
  <ResultItem
    item={item.result}
    tier={item.tier}
    solo={item.only && item.result?.kind === 'group' && item.result?.chooser === 'playerChooses'}
    titled
  />
{/snippet}

{#if tiers !== null}
  <IoSection
    label={localize('FABRICATE.App.Crafting.Detail.OutcomesTitle')}
    hint={localize('FABRICATE.App.Crafting.Detail.OutcomesHint')}
    section="outcome-tiers"
  >
    {#if rows.length > 0}
      <OutcomeLadder
        tiers={rows}
        emptyTierText={localize('FABRICATE.App.Crafting.Detail.TierNoAward')}
        {reachedId}
        {yieldRow}
        stacked
        reachedLabel={localize('FABRICATE.App.Crafting.Detail.YourRoll')}
        successLabel={localize('FABRICATE.Check.Evidence.Success')}
        failureLabel={localize('FABRICATE.Check.Evidence.Failure')}
      />
    {:else}
      <EmptyState note hint={localize('FABRICATE.App.Crafting.Detail.NoOutcomes')} />
    {/if}
  </IoSection>
{/if}
