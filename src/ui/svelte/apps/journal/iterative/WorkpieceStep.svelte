<!-- Svelte 5 runes mode -->
<!--
  The live step's body (issue 3011, D-5): the workpiece's counters under its started-with and
  saved caption, the step's results with the one the rules select now, its active statuses when
  the run's terms define any, this session's circumstance while they are on, and one card per
  Crafting Action. A redacted run draws no results, because they would name the recipe's yields.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `iterative` | the workpiece step's view (`counters`, `supply`, `routes`, `statuses`, `circumstance`, …) | required | the step to draw, read by the view from the run's iterative block |
  | `saving` | boolean | `false` | while this run's press saves |
  | `now` | number | `NaN` | the journal's world time, which the supply is read at |
  | `rest` | a `restReading` or `null` | `null` | the step's pending rest, read once by the view |
  | `whenOf` | `(at) => string` | `() => ''` | words a world-time moment, as a waiting card names it |

  Callbacks: `cardState`, `materialsOf`, `onPress` and `onChooseMaterial` belong to the view.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Kicker from '../../../components/Kicker.svelte';
  import Notice from '../../../components/Notice.svelte';
  import OutcomeLadder from '../../../components/OutcomeLadder.svelte';
  import ActionCard from './ActionCard.svelte';
  import CircumstanceBanner from './CircumstanceBanner.svelte';
  import CounterSection from './CounterSection.svelte';
  import WorkpieceStatusRow from './WorkpieceStatusRow.svelte';
  import { routeLadderRows } from '../../../../presenters/iterative/iterativeRoutes.js';
  import { journalYield } from '../../../../presenters/iterative/workpieceStepCard.js';
  import { quantityText } from '../runDetailPresentation.js';
  import {
    supplyCaption,
    supplyViewOf,
    readyCards,
  } from '../../../../presenters/iterative/iterativeSupply.js';

  const STEP_FORMATS = Object.freeze({ quantity: quantityText });

  const K = Object.freeze({
    saved: 'FABRICATE.App.Journal.Iterative.Workpiece.Saved',
    saving: 'FABRICATE.App.Journal.Iterative.Workpiece.Saving',
    actions: 'FABRICATE.App.Journal.Iterative.Workpiece.ActionsKicker',
    actionsCaption: 'FABRICATE.App.Journal.Iterative.Workpiece.ActionsCaption',
    results: 'FABRICATE.App.Journal.Iterative.Route.Label',
    now: 'FABRICATE.App.Journal.Iterative.Route.NowPill',
    success: 'FABRICATE.Check.Evidence.Success',
    failure: 'FABRICATE.Check.Evidence.Failure',
    none: 'FABRICATE.App.Journal.Yields.None',
  });

  let {
    iterative,
    saving = false,
    now = NaN,
    rest = null,
    whenOf = () => '',
    cardState,
    materialsOf = () => [],
    onPress,
    onChooseMaterial = () => {},
  } = $props();

  const caption = $derived(
    [
      iterative.startedLine ? '' : iterative.meta?.startedWith,
      iterative.meta?.hidden,
      localize(saving ? K.saving : K.saved),
    ]
      .filter(Boolean)
      .join(' ')
  );
  const supply = $derived(supplyViewOf(iterative.supply, now));
  const cards = $derived(readyCards(iterative, supply, localize));
  // A resting or ended step has no next session to spend, so it names no supply.
  const supplied = $derived(
    iterative.nextSession != null && !iterative.rest ? supplyCaption(supply, localize) : null
  );
  const routeRows = $derived(
    routeLadderRows(iterative.routes, (item) => journalYield(item, localize, STEP_FORMATS))
  );
</script>

<div class="workpiece-step">
  <CounterSection
    counters={iterative.counters ?? []}
    {caption}
    hint={iterative.restHint ?? ''}
    started={iterative.startedLine ?? null}
  >
    {#if !iterative.redacted && routeRows.length > 0}
      <OutcomeLadder
        tiers={routeRows}
        reachedId={iterative.routes.reachedId}
        reachedLabel={localize(K.now)}
        label={localize(K.results)}
        emptyTierText={localize(K.none)}
        successLabel={localize(K.success)}
        failureLabel={localize(K.failure)}
      />
    {/if}
  </CounterSection>
  {#if iterative.statuses}<WorkpieceStatusRow statuses={iterative.statuses} />{/if}
  {#if iterative.circumstance}<CircumstanceBanner {iterative} {rest} />{/if}
  <section class="workpiece-step-section">
    <div class="workpiece-step-heading">
      <Kicker as="span">{localize(K.actions)}</Kicker>
      {#if supplied?.kind === 'limited'}
        <span class="workpiece-step-caption" data-iterative-actions-caption="limited"
          >{supplied.text}</span
        >
      {:else if !supplied}
        <span class="workpiece-step-caption">{localize(K.actionsCaption)}</span>
      {/if}
    </div>
    {#if supplied?.kind === 'empty'}
      <div data-iterative-actions-caption="empty">
        <Notice tone="warning" title={supplied.text} icon="fas fa-hourglass-half" />
      </div>
    {/if}
    <div class="workpiece-cards">
      {#each cards as card (card.actionId)}
        <ActionCard
          {card}
          state={cardState(card)}
          {rest}
          {whenOf}
          {onPress}
          materials={materialsOf(card)}
          {onChooseMaterial}
        />
      {/each}
    </div>
  </section>
</div>

<style>
  .workpiece-step,
  .workpiece-step-section {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
  .workpiece-step-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--fab-space-2);
  }
  .workpiece-step-caption {
    font-size: 10.5px;
    color: var(--fab-text-muted);
  }
  .workpiece-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    grid-auto-rows: 1fr;
    gap: var(--fab-space-2);
  }
</style>
