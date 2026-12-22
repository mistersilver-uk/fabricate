<!-- Svelte 5 runes mode -->
<!--
  ConsumptionPlanPanel states what a craft will spend before it is spent:
  one row per planned item with the quantity that item contributes, plus a
  pending line naming the requirements still to choose.

  It renders the projection from `util/requirementSlots.js#buildConsumptionPlan`
  rather than re-deriving anything, so "the tiles are what is consumed" holds by
  construction: the essence rows are the pool's per-carrier allocation (the block
  contributes at most one plan entry per item key however many requirements that
  item funds), and the non-essence rows are the rail's own resolved slots.

  The "still to choose" join uses a list formatter, never an authored separator key
  — a comma-and-"and" join is locale-specific. `foundryBridge.formatList` owns that
  read (it wraps Foundry's `game.i18n.getListFormatter()`, an `Intl.ListFormat` bound
  to the active language) and is this panel's DEFAULT, so the locale-aware join is
  what ships. The `formatList` prop stays as an injection seam for tests and for a
  caller that needs a different join.

  `overshoots` is the pool's surplus per essence, from `essenceOvershoots`: one line each,
  beneath the rows, because no row's quantity states what the craft spends beyond its need.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Well from '../../../components/Well.svelte';
  import Medallion from '../../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { formatList as localeFormatList, localize } from '../../../util/foundryBridge.js';
  import EssenceContribution from './EssenceContribution.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import DetailsButton from '../../../components/DetailsButton.svelte';
  import {
    detailsOpener,
    ingredientDetailsKey,
    getItemDetailsHost,
    useSource,
  } from '../itemDetailsContext.js';

  let {
    // `{ rows, pending }` from buildConsumptionPlan.
    plan = null,
    overshoots = [],
    // Locale-aware list formatter: (string[]) => string. Defaults to the bridge's
    // own, so an omitted prop still joins through the active language. Deliberately
    // NOT guarded with a `typeof … === 'function'` fallback at the call site: such a
    // guard would swallow a parent that forwards a dead `null`, which is precisely
    // the defect this default exists to close.
    formatList = localeFormatList,
    // Inside a card the plan is a well, because a card never contains a card.
    nested = false,
    // The step the plan belongs to when the recipe has several, which prefixes its details keys.
    stepId = '',
    // The ingredient set the plan spends, which its details keys name.
    setId = '',
  } = $props();

  const rows = $derived(Array.isArray(plan?.rows) ? plan.rows : []);
  const pending = $derived(Array.isArray(plan?.pending) ? plan.pending : []);

  // A component row opens its details when the recipe holds an entry for it. The modal reads the
  // row's need and holding from the live plan, so a changed choice cannot leave it stale.
  const host = getItemDetailsHost();
  function opener(row) {
    const source = () => {
      const live = rows.find((candidate) => candidate.key === row.key);
      return live ? useSource(live) : null;
    };
    const state = localize('FABRICATE.App.Crafting.ItemDetails.Needed', { count: row.quantity });
    return detailsOpener(host, ingredientDetailsKey(row, stepId, setId), {
      name: row.name,
      state,
      source,
    });
  }

  function pendingLabel(entry) {
    return entry.kind === 'essence'
      ? localize('FABRICATE.App.Crafting.ConsumptionPlan.EssenceRequirement', { name: entry.name })
      : entry.name;
  }

  const pendingText = $derived(
    pending.length === 0
      ? ''
      : localize('FABRICATE.App.Crafting.ConsumptionPlan.StillToChoose', {
          items: formatList(pending.map(pendingLabel)),
        })
  );
</script>

{#snippet identity(row)}
  <Medallion {...resolveCraftingArt(row.img, 'fa-solid fa-cube')} alt="" size={30} glyph={13.5} />
  <span class="consumption-plan-body">
    <span class="consumption-plan-name">{row.name}</span>
    {#if row.contributions.length > 0}
      <span class="consumption-plan-contributions">
        {#each row.contributions as contribution (contribution.essenceId)}
          <EssenceContribution
            icon={contribution.icon}
            name={contribution.name}
            amount={contribution.amount}
            required={contribution.required}
            colorToken={contribution.colorToken}
          />
        {/each}
      </span>
    {/if}
  </span>
{/snippet}

{#snippet body()}
  <div class="consumption-plan">
    <p class="consumption-plan-title">
      <i class="fa-solid fa-basket-shopping" aria-hidden="true"></i>
      <Kicker as="span">{localize('FABRICATE.App.Crafting.ConsumptionPlan.Title')}</Kicker>
    </p>

    {#if rows.length === 0}
      <EmptyState note hint={localize('FABRICATE.App.Crafting.ConsumptionPlan.Empty')} />
    {:else}
      <ul class="consumption-plan-rows">
        {#each rows as row (row.key)}
          {@const open = opener(row)}
          <li class="consumption-plan-row" data-consumption-row={row.key}>
            <span class="consumption-plan-identity">
              {#if open}
                <DetailsButton
                  stretch
                  label={open.label}
                  onclick={open.open}
                  data-details-key={ingredientDetailsKey(row, stepId, setId)}
                >
                  {@render identity(row)}
                </DetailsButton>
              {:else}
                {@render identity(row)}
              {/if}
            </span>
            <!--
            A currency row states its whole cost in its name ("100 gp"), so it renders
            neither span. Its `owned` is the evaluation's placeholder rather
            than a coin balance, and its `quantity` is the price in coin units — together
            they read "100 gp … You own 0 … ×100" for a player who may be carrying ten
            times the price. The row itself stays: a currency cost is spent by the craft.
          -->
            {#if !row.isCurrency}
              <span class="consumption-plan-owned">
                {localize('FABRICATE.App.Crafting.ConsumptionPlan.Owned', { count: row.owned })}
              </span>
              <span class="consumption-plan-qty" class:is-short={!row.sufficient}
                >×{row.quantity}</span
              >
            {/if}
          </li>
        {/each}
      </ul>
      {#each overshoots as overshoot (overshoot.essenceId)}
        <p class="consumption-plan-overshoot" data-consumption-overshoot={overshoot.essenceId}>
          {localize('FABRICATE.App.Crafting.ConsumptionPlan.Overshoot', {
            essence: overshoot.name,
            amount: overshoot.amount,
          })}
        </p>
      {/each}
    {/if}

    {#if pendingText}
      <p class="consumption-plan-pending" data-consumption-pending>
        <i class="fa-solid fa-hand-pointer" aria-hidden="true"></i>
        {pendingText}
      </p>
    {/if}
  </div>
{/snippet}

{#if nested}
  <Well data-recipe-section="consumption-plan">{@render body()}</Well>
{:else}
  <InspectorCard data-recipe-section="consumption-plan">{@render body()}</InspectorCard>
{/if}

<style>
  .consumption-plan {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  /* The caller's own flex row, kept: `library.html`'s `<Kicker>` entry draws the kicker as a plain span
     inside a caller-owned row, and this one carries the leading accent glyph. Everything the
     kicker now owns — size, weight, case, tracking and ink — is gone from here. */
  .consumption-plan-title {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin: 0;
  }

  .consumption-plan-title i {
    color: var(--fab-accent);
    font-size: 11px;
  }

  .consumption-plan-rows {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .consumption-plan-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .consumption-plan-identity {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .consumption-plan-body {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .consumption-plan-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    font-weight: 600;
    color: var(--fab-text);
  }

  .consumption-plan-contributions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }

  .consumption-plan-owned {
    flex: 0 0 auto;
    font-size: 10px;
    color: var(--fab-text-subtle);
  }

  .consumption-plan-qty {
    flex: 0 0 auto;
    font-family: var(--fab-font-mono);
    font-size: 12px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: var(--fab-text-muted);
  }

  .consumption-plan-qty.is-short {
    color: var(--fab-danger-text);
  }

  .consumption-plan-overshoot {
    margin: 0;
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .consumption-plan-pending {
    display: flex;
    align-items: flex-start;
    gap: var(--fab-space-chip);
    margin: 0;
    font-size: 11px;
    color: var(--fab-accent);
  }

  .consumption-plan-pending i {
    margin-top: var(--fab-space-2xs);
    font-size: 10px;
  }
</style>
