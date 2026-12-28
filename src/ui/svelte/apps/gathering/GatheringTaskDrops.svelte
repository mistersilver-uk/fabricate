<!-- Svelte 5 runes mode -->
<!--
  GatheringTaskDrops renders the right-column "What you might find" section for
  the selected task: the reward-selection and event hints, the drops as one shared
  `YieldScale` in authored row order, and one `RowDisclosure` beneath
  the scale that opens every drop's modifier breakdown, each headed by its drop.

  Rows keep authored order under every reward selection mode and never re-sort by chance. Each
  row states the engine's own `threshold`, the effective roll its find needs.

  Data comes from `services.getGatheringDropBreakdown` (resolved lazily by the
  parent for the selected task); `breakdown` is
  `{ drops, awardMode, awardLimit, eventPolicy, failureRule }`. The hints read in that order: how
  finds are awarded, the failure rule, then events, which no longer promise success where the rule
  can fail the attempt. With no drops, not loading and not in error, the section renders only that
  fail tier, or nothing.

  Below a d100 task's drops, one `OutcomeLadder` fail tier says what a failed attempt awards:
  `failureYields`, its Failure set as the listing row sends it where the failure policy permits
  it, else nothing. It is drawn when the set awards something, or when the failure rule or the
  events can fail the attempt, so the hints need not say a failure awards nothing; a task with no
  drops draws that tier alone.

  Where `choicesVeiled`, a blind place's player view, a tier or set with nothing to show draws its
  heading alone, since "Awards nothing." could be a hidden choice; a refused tier still says so.

  A Simple or Routed task's outcomes come from its listing row instead, as `outcomes` with `rolls`:
  a Routed row's `tiers` as they come, each with its band, one the engine refuses saying it needs
  setup; for Simple one `OutcomeLadder` tier for a task that does not roll, else a pass tier and a
  fail tier, the fail tier saying it awards nothing where the task sends no Failure set. None draws
  a chance.

  The fourth state is the fetch failing. Clearing the breakdown would render exactly what "this
  task has no drops" renders, so the parent passes `error` and this section says so, at
  `data-gathering-drops-state="error"`.
-->
<script>
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import Notice from '../../components/Notice.svelte';
  import OutcomeLadder from '../../components/OutcomeLadder.svelte';
  import RowDisclosure from '../../components/RowDisclosure.svelte';
  import YieldScale from '../../components/YieldScale.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { toPercent as pct } from '../../util/gatheringFormat.js';
  import GatheringDropModifiers from './GatheringDropModifiers.svelte';
  import { namedYields, routedLadderTiers } from './gatheringRoutedLadder.js';

  let {
    breakdown = null,
    // The ladder tier the last attempt's roll reached, marked "Your roll", or null.
    reachedId = null,
    loading = false,
    error = false,
    outcomes = null,
    rolls = false,
    failureYields = [],
    choicesVeiled = false,
  } = $props();

  /** The drop tile's stand-in when a drop record carries no artwork of its own. */
  const DEFAULT_DROP_IMG = 'icons/svg/item-bag.svg';
  /** A drop the world left nameless still has to be named, so the row names the kind. */
  const NAMELESS_DROP = 'FABRICATE.Labels.UnknownComponent';

  const named = (items) => namedYields(items, localize);
  const ladderTiers = $derived(
    !outcomes
      ? []
      : Array.isArray(outcomes.tiers)
        ? routedLadderTiers(outcomes.tiers, localize)
        : rolls
          ? [
              {
                id: 'pass',
                name: localize('FABRICATE.App.Gathering.Detail.OutcomePass'),
                yields: named(outcomes.success),
              },
              {
                id: 'fail',
                name: localize('FABRICATE.App.Gathering.Detail.OutcomeFail'),
                fail: true,
                yields: named(outcomes.failure),
              },
            ]
          : [
              {
                id: 'every',
                name: localize('FABRICATE.App.Gathering.Detail.OutcomeEveryAttempt'),
                yields: named(outcomes.success),
              },
            ]
  );

  // A veiled view's empty tier draws its heading alone; a refused one keeps its own sentence.
  const quiet = (tier) => ({ ...tier, bare: choicesVeiled && !tier.refused });
  const tiers = $derived(ladderTiers.map(quiet));

  const drops = $derived(Array.isArray(breakdown?.drops) ? breakdown.drops : []);
  const hasDrops = $derived(drops.length > 0);
  const entries = $derived(
    drops.map((drop, index) => ({
      id: String(drop.id ?? index),
      name: drop.name || localize(NAMELESS_DROP),
      art: drop.img || DEFAULT_DROP_IMG,
      // A rolled amount shows its expression, never a number no roll has made yet.
      qty: drop.quantityFormula || Number(drop.quantity) || 1,
      chance: pct(drop.finalChance),
      threshold: drop.threshold,
      drop,
    }))
  );
  const scaleLabels = {
    threshold: (entry) =>
      Number.isFinite(entry.threshold)
        ? localize('FABRICATE.App.Gathering.Detail.DropThreshold', { threshold: entry.threshold })
        : '',
    quantity: (entry) => localize('FABRICATE.App.Gathering.Detail.DropQuantity', { x: entry.qty }),
    chance: (entry) => `${entry.chance}%`,
  };

  const awardHint = $derived.by(() => {
    switch (breakdown?.awardMode) {
      case 'allDrops':
        return localize('FABRICATE.App.Gathering.Detail.AwardModeAll');
      case 'limitedDrops':
        return localize('FABRICATE.App.Gathering.Detail.AwardModeLimited', {
          x: Number(breakdown?.awardLimit ?? 1),
        });
      case 'highestRankedDrop':
        return localize('FABRICATE.App.Gathering.Detail.AwardModeHighest');
      case 'rarestDrop':
        return localize('FABRICATE.App.Gathering.Detail.AwardModeRarest');
      case 'limitedRarestDrops':
        return localize('FABRICATE.App.Gathering.Detail.AwardModeLimitedRarest', {
          x: Number(breakdown?.awardLimit ?? 1),
        });
      default:
        return '';
    }
  });
  const failureRule = $derived(breakdown?.failureRule ?? null);
  const ruleHint = $derived.by(() => {
    if (failureRule?.rule === 'natural1')
      return localize('FABRICATE.App.Gathering.Detail.FailureRuleNatural1');
    if (failureRule?.rule === 'threshold')
      return localize('FABRICATE.App.Gathering.Detail.FailureRuleBelow', {
        below: failureRule.below,
      });
    return '';
  });
  const eventHint = $derived.by(() => {
    const policy = breakdown?.eventPolicy;
    if (policy === 'failureWithEvent')
      return localize('FABRICATE.App.Gathering.Detail.EventImpactFailure');
    if (!policy) return '';
    return localize(
      ruleHint !== ''
        ? 'FABRICATE.App.Gathering.Detail.EventImpactEither'
        : 'FABRICATE.App.Gathering.Detail.EventImpactSuccess'
    );
  });

  const failureTiers = $derived.by(() => {
    const yields = named(failureYields);
    const canFail = ruleHint !== '' || breakdown?.eventPolicy === 'failureWithEvent';
    if (yields.length === 0 && !canFail) return [];
    const name = localize('FABRICATE.App.Gathering.Detail.OutcomeFail');
    return [quiet({ id: 'fail', name, fail: true, yields })];
  });

  const breakdownLabel = localize('FABRICATE.App.Gathering.Detail.ChanceBreakdown');
  const instanceId = $props.id();
  const regionId = `fab-drop-breakdown-${instanceId}`;
  const labelId = `${regionId}-label`;
  let breakdownOpen = $state(false);
</script>

{#if tiers.length > 0}
  <InspectorCard
    class="gathering-task-drops"
    data-gathering-drops=""
    data-gathering-drops-state="outcomes"
  >
    <Kicker as="p">{localize('FABRICATE.App.Gathering.Detail.WhatYouMightFind')}</Kicker>
    <OutcomeLadder
      {tiers}
      emptyTierText={localize('FABRICATE.App.Gathering.Detail.OutcomeEmpty')}
      {reachedId}
      reachedLabel={localize('FABRICATE.App.Gathering.Outcome.YourRoll')}
      successLabel={localize('FABRICATE.Check.Evidence.Success')}
      failureLabel={localize('FABRICATE.Check.Evidence.Failure')}
      data-gathering-outcomes={rolls ? 'rolls' : 'no-roll'}
    />
  </InspectorCard>
{:else if loading}
  <InspectorCard
    class="gathering-task-drops"
    data-gathering-drops=""
    data-gathering-drops-state="loading"
  >
    <Kicker as="p">{localize('FABRICATE.App.Gathering.Detail.WhatYouMightFind')}</Kicker>
    <p class="gathering-task-drops-loading">
      <i class="fas fa-spinner fa-spin" aria-hidden="true"></i>
      {localize('FABRICATE.App.Gathering.Detail.DropsLoading')}
    </p>
  </InspectorCard>
{:else if error}
  <InspectorCard
    class="gathering-task-drops"
    data-gathering-drops=""
    data-gathering-drops-state="error"
  >
    <Kicker as="p">{localize('FABRICATE.App.Gathering.Detail.WhatYouMightFind')}</Kicker>
    <!-- Title and detail, not one string in `title`. `Notice`'s title is 12px/600 in the
         tone's ink with no declared `line-height`, which is a heading slot; a whole
         120-character two-sentence string handed to it would render as a three-line heading.
         The sentences already split at the seam the primitive draws — what
         went wrong, then what to do next — which is exactly `detail`'s stated job, and
         `FabricateAppRoot`'s companion fault strip splits its own copy the same way. -->
    <Notice
      tone="danger"
      title={localize('FABRICATE.App.Gathering.Detail.DropsError')}
      detail={localize('FABRICATE.App.Gathering.Detail.DropsErrorDetail')}
      data-gathering-drops-error=""
    />
  </InspectorCard>
{:else if hasDrops}
  <InspectorCard
    class="gathering-task-drops"
    data-gathering-drops=""
    data-gathering-drops-state="ready"
  >
    <Kicker as="p">{localize('FABRICATE.App.Gathering.Detail.WhatYouMightFind')}</Kicker>

    {#if awardHint !== '' || eventHint !== '' || ruleHint !== ''}
      <ul class="gathering-task-drops-hints" data-gathering-drops-hints>
        {#if awardHint !== ''}
          <li><i class="fas fa-gift" aria-hidden="true"></i><span>{awardHint}</span></li>
        {/if}
        {#if ruleHint !== ''}
          <li data-gathering-failure-rule={failureRule.rule}>
            <i class="fas fa-circle-xmark" aria-hidden="true"></i><span>{ruleHint}</span>
          </li>
        {/if}
        {#if eventHint !== ''}
          <li><i class="fas fa-skull" aria-hidden="true"></i><span>{eventHint}</span></li>
        {/if}
      </ul>
    {/if}

    <YieldScale {entries} order="authored" labels={scaleLabels} />

    {#if failureTiers.length > 0}
      <OutcomeLadder
        tiers={failureTiers}
        emptyTierText={localize('FABRICATE.App.Gathering.Detail.OutcomeEmpty')}
        failureLabel={localize('FABRICATE.Check.Evidence.Failure')}
        data-gathering-outcomes="d100-failure"
      />
    {/if}

    <!-- One labelled row, its chevron beside the label rather than inside a button. -->
    <div class="gathering-task-drops-breakdown" data-gathering-drops-breakdown>
      <span
        class="gathering-task-drops-breakdown-label"
        id={labelId}
        data-gathering-drops-breakdown-label>{breakdownLabel}</span
      >
      <RowDisclosure
        expanded={breakdownOpen}
        controls={breakdownOpen ? regionId : ''}
        ariaLabel={breakdownLabel}
        data-gathering-drops-disclosure=""
        onToggle={(next) => (breakdownOpen = next)}
      />
    </div>
    {#if breakdownOpen}
      <div
        class="gathering-task-drops-breakdown-region"
        id={regionId}
        role="group"
        aria-labelledby={labelId}
      >
        {#each entries as entry (entry.id)}
          <GatheringDropModifiers drop={entry.drop} name={entry.name} />
        {/each}
      </div>
    {/if}
  </InspectorCard>
{:else if failureTiers.length > 0}
  <InspectorCard
    class="gathering-task-drops"
    data-gathering-drops=""
    data-gathering-drops-state="failure-only"
  >
    <Kicker as="p">{localize('FABRICATE.App.Gathering.Detail.WhatYouMightFind')}</Kicker>
    <OutcomeLadder
      tiers={failureTiers}
      emptyTierText={localize('FABRICATE.App.Gathering.Detail.OutcomeEmpty')}
      failureLabel={localize('FABRICATE.Check.Evidence.Failure')}
      data-gathering-outcomes="d100-failure"
    />
  </InspectorCard>
{/if}

<style>
  .gathering-task-drops-loading {
    margin: 0;
    display: flex;
    align-items: center;
    gap: var(--fab-space-chip);
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .gathering-task-drops-hints {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .gathering-task-drops-hints li {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-chip);
  }

  .gathering-task-drops-hints i {
    font-size: 10px;
  }

  .gathering-task-drops-breakdown {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .gathering-task-drops-breakdown-label {
    color: var(--fab-text-muted);
    font-size: 12px;
    font-weight: 600;
  }

  .gathering-task-drops-breakdown-region {
    display: flex;
    flex-direction: column;
  }
</style>
