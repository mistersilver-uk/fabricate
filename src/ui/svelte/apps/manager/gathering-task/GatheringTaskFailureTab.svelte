<!--
  A d100 task's Failure tab, drawn while its system can fail an attempt (`routes`, from
  `d100FailureRoutes`): a callout stating how an attempt fails, with the button that opens the
  gathering check, then the Failure set and the events tied to failing.
  The Failure set is the reserved slot, shown while results on failure are on or the task holds
  one, and written through `onUpdateSlot`; with neither, its card says why a failure awards nothing.
  While shown, its lead adds that `or…` turns a bare row into a choice, which the card draws.
  The ties are written whole as `failureEvents` through `onUpdateTask`, and offered only where a
  rule or a trigger can fail the attempt (`routes.ties`), as an event's own failure reads none.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import RecipeResultGroupCard from '../recipe/RecipeResultGroupCard.svelte';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import GatheringTaskFailureEvents from './GatheringTaskFailureEvents.svelte';
  import { failureEventsOf } from './gatheringFailureTab.js';

  let {
    text,
    task,
    routes,
    failureGroup,
    holdsFailure = false,
    failureResults = false,
    managedItemOptions = [],
    // The result kinds the Failure set's adder offers; null keeps the card's own.
    resultKinds = null,
    eventOptions = [],
    modifierMode = 'additive',
    onUpdateSlot = () => {},
    onUpdateTask = () => {},
    onOpenCheck = null,
    onOpenEvents = null,
  } = $props();

  const fill = (template, values) =>
    Object.entries(values).reduce(
      (line, [name, value]) => line.replace(`{${name}}`, value),
      template
    );

  const title = $derived.by(() => {
    if (routes.rule === 'natural1')
      return text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Failure.RuleNatural1',
        'Fails on a natural 1'
      );
    if (routes.rule === 'threshold') {
      return fill(
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Failure.RuleBelow',
          'Fails on a roll under {below}'
        ),
        {
          below: String(routes.below),
        }
      );
    }
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Failure.RuleNone',
      'Only a trigger or an event fails it'
    );
  });
  const body = $derived(
    [
      routes.triggers === 1 &&
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Failure.TriggerOne',
          'A check trigger can also fail it.'
        ),
      routes.triggers > 1 &&
        fill(
          text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Failure.Triggers',
            '{count} check triggers can also fail it.'
          ),
          {
            count: String(routes.triggers),
          }
        ),
      routes.events &&
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Failure.Events',
          'An event that fires fails it, under the event outcome rule.'
        ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Failure.SetOnCheck',
        'Set on the gathering check.'
      ),
    ]
      .filter(Boolean)
      .join(' ')
  );
  const showsSlot = $derived(failureResults || holdsFailure);
  // Results on failure on: what the set does; held while off: that it awards nothing; else why.
  const slotHint = $derived.by(() => {
    if (failureResults) {
      return text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.D100FailureOnHint',
        'A failed attempt awards this set in place of any drop.'
      );
    }
    if (holdsFailure)
      return text('FABRICATE.Admin.Manager.Environment.Tasks.Results.D100FailureHint');
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.D100FailureOffHint',
      'Results on failure are off for this system, so a failed attempt awards nothing. Switch them on under the gathering check’s On failure.'
    );
  });
</script>

{#snippet openCheck()}
  <Button data-gathering-failure-open-check="" onclick={() => onOpenCheck?.()}>
    <span
      >{text('FABRICATE.Admin.Manager.Environment.Tasks.Failure.OpenCheck', 'Open the check')}</span
    >
    <i class="fas fa-arrow-right" aria-hidden="true"></i>
  </Button>
{/snippet}

<div class="manager-task-results-heading" data-tab-heading>
  <Callout
    tone="danger"
    icon="fas fa-circle-xmark"
    {title}
    text={body}
    actions={onOpenCheck ? openCheck : undefined}
    data-gathering-failure-routes={routes.rule}
  />
</div>

<GatheringTaskCard
  class="manager-task-results-card"
  title={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Results.D100FailureTitle',
    'On a failed attempt'
  )}
  hint={showsSlot
    ? `${slotHint} ${text('FABRICATE.Admin.Manager.Environment.Tasks.Results.ChoiceHint', 'Turn a result into a choice with or… to offer alternatives, picked by the player or drawn by a roll.')}`
    : slotHint}
  data-gathering-task-results="d100-failure"
  data-set-card-scope
>
  {#if showsSlot}
    <RecipeResultGroupCard
      group={failureGroup}
      componentOptions={managedItemOptions}
      {resultKinds}
      failureResultsAllowed={failureResults}
      policyNote={false}
      reservedRole="failure"
      staticLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.FailureSet')}
      onChange={(nextGroup) => onUpdateSlot('failure', nextGroup)}
    />
  {/if}
</GatheringTaskCard>

<GatheringTaskFailureEvents
  {text}
  ties={failureEventsOf(task)}
  events={eventOptions}
  {modifierMode}
  readable={routes.ties !== false}
  {onOpenEvents}
  onChange={(failureEvents) => onUpdateTask({ failureEvents })}
/>

<style>
  /* The panel is a grid, so a wide heading would widen every card below it. */
  .manager-task-results-heading {
    min-width: 0;
  }
</style>
