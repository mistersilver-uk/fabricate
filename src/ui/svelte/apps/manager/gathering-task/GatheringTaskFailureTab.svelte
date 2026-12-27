<!--
  A d100 task's Failure tab, drawn while its system can fail an attempt (`routes`, from
  `d100FailureRoutes`): a callout stating how an attempt fails, with the button that opens the
  gathering check, then the Failure set and the events tied to failing.
  The Failure set is the reserved slot, shown while results on failure are on or the task holds
  one, and written through `onUpdateSlot`; with neither, its card says why a failure awards nothing.
  The ties are written whole as `failureEvents` through `onUpdateTask`.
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
    eventOptions = [],
    modifierMode = 'additive',
    onUpdateSlot = () => {},
    onUpdateTask = () => {},
    onOpenCheck = null,
  } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Failure';
  const RESULTS = 'FABRICATE.Admin.Manager.Environment.Tasks.Results';
  const fill = (template, values) =>
    Object.entries(values).reduce(
      (line, [name, value]) => line.replace(`{${name}}`, value),
      template
    );

  const title = $derived.by(() => {
    if (routes.rule === 'natural1') return text(`${KEY}.RuleNatural1`, 'Fails on a natural 1');
    if (routes.rule === 'threshold') {
      return fill(text(`${KEY}.RuleBelow`, 'Fails on a roll under {below}'), {
        below: String(routes.below),
      });
    }
    return text(`${KEY}.RuleNone`, 'No roll fails it on its own');
  });
  const body = $derived(
    [
      routes.triggers === 1 && text(`${KEY}.TriggerOne`, 'A check trigger can also fail it.'),
      routes.triggers > 1 &&
        fill(text(`${KEY}.Triggers`, '{count} check triggers can also fail it.'), {
          count: String(routes.triggers),
        }),
      routes.events &&
        text(`${KEY}.Events`, 'An event that fires fails it, under the event outcome rule.'),
      text(`${KEY}.SetOnCheck`, 'Set on the gathering check.'),
    ]
      .filter(Boolean)
      .join(' ')
  );
  const showsSlot = $derived(failureResults || holdsFailure);
</script>

{#snippet openCheck()}
  <Button data-gathering-failure-open-check="" onclick={() => onOpenCheck?.()}>
    <span>{text(`${KEY}.OpenCheck`, 'Open the check')}</span>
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
  title={text(`${RESULTS}.D100FailureTitle`, 'On a failed attempt')}
  hint={showsSlot
    ? text(`${RESULTS}.D100FailureHint`)
    : text(
        `${RESULTS}.D100FailureOffHint`,
        'Results on failure are off for this system, so a failed attempt awards nothing. Switch them on under the gathering check’s On failure.'
      )}
  data-gathering-task-results="d100-failure"
  data-set-card-scope
>
  {#if showsSlot}
    <RecipeResultGroupCard
      group={failureGroup}
      componentOptions={managedItemOptions}
      failureResultsAllowed={failureResults}
      reservedRole="failure"
      staticLabel={text(`${RESULTS}.SimpleFailure`)}
      onChange={(nextGroup) => onUpdateSlot('failure', nextGroup)}
    />
  {/if}
</GatheringTaskCard>

<GatheringTaskFailureEvents
  {text}
  ties={failureEventsOf(task)}
  events={eventOptions}
  {modifierMode}
  onChange={(failureEvents) => onUpdateTask({ failureEvents })}
/>

<style>
  /* The panel is a grid, so a wide heading would widen every card below it. */
  .manager-task-results-heading {
    min-width: 0;
  }
</style>
