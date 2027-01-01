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
  import ListRow from '../../../components/ListRow.svelte';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { formatList as localeFormatList, localize } from '../../../util/foundryBridge.js';
  import EssenceContribution from './EssenceContribution.svelte';
  import IoSection from './IoSection.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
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
    // Inside a step's card the plan draws without a box, because a card never contains a card.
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
    const needed = localize('FABRICATE.App.Crafting.ItemDetails.Needed', { count: row.quantity });
    const state = missingOf(row) > 0 ? formatList([needed, ownedText(row)]) : needed;
    return detailsOpener(host, ingredientDetailsKey(row, stepId, setId), {
      name: row.name,
      state,
      source,
    });
  }

  // A shortfall is said in words, in the row and in its button's name, so it never rests on colour.
  const missingOf = (row) => (row.isCurrency ? 0 : Math.max(0, row.quantity - row.owned));
  const ownedText = (row) =>
    missingOf(row) > 0
      ? localize('FABRICATE.App.Crafting.ConsumptionPlan.OwnedShort', {
          count: row.owned,
          missing: missingOf(row),
        })
      : localize('FABRICATE.App.Crafting.ConsumptionPlan.Owned', { count: row.owned });

  const pendingText = $derived(
    pending.length === 0
      ? ''
      : localize('FABRICATE.App.Crafting.ConsumptionPlan.StillToChoose', {
          items: formatList(pending.map((entry) => entry.name)),
        })
  );
</script>

{#snippet contributions(row)}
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
{/snippet}

<IoSection
  label={localize('FABRICATE.App.Crafting.ConsumptionPlan.Title')}
  {nested}
  section="consumption-plan"
>
  {#if rows.length === 0}
    <EmptyState note hint={localize('FABRICATE.App.Crafting.ConsumptionPlan.Empty')} />
  {:else}
    <ul class="consumption-plan-rows">
      {#each rows as row (row.key)}
        {@const open = opener(row)}
        {@const mark = resolveCraftingArt(row.img, 'fa-solid fa-cube')}
        <!--
          A currency row states its whole cost in its name ("100 gp"), so it shows neither
          figure: its `owned` is the evaluation's placeholder rather than a coin balance, and
          its `quantity` is the price in coin units. The row stays: the craft spends it.
        -->
        <li class="consumption-plan-row">
          <ListRow
            name={row.name}
            art={mark.art}
            icon={mark.icon}
            markSize={30}
            tone={row.sufficient || row.isCurrency ? 'neutral' : 'danger'}
            detail={row.isCurrency ? '' : ownedText(row)}
            detailAlign="end"
            quantity={row.isCurrency ? null : `×${row.quantity}`}
            meta={row.contributions.length > 0 ? spent : undefined}
            onOpen={open?.open ?? null}
            ariaLabel={open?.label ?? ''}
            openProps={{
              'data-details-key': open ? ingredientDetailsKey(row, stepId, setId) : undefined,
            }}
            nameClass="consumption-plan-name"
            data-consumption-row={row.key}
          />
          {#snippet spent()}{@render contributions(row)}{/snippet}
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
</IoSection>

<style>
  .consumption-plan-rows {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .consumption-plan-contributions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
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
