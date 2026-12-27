<!--
  A Routed gathering task's result sets on its Results tab. The check's outcomes lead, read-only in
  `RoutingOverview`, each with its band and the set it is assigned to, or why it awards none. Each
  set follows in `RecipeResultsSection` under check routing, where Assign is the one control that
  assigns an outcome to a set: an outcome belongs to one set, so assigning it moves it here, and
  an outcome with no name is not offered. Sets are written whole through `onUpdateResultGroups`.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import RoutingOverview from '../../../components/RoutingOverview.svelte';
  import RecipeResultsSection from '../recipe/RecipeResultsSection.svelte';
  import { addResultGroup } from '../recipe/recipeRoutingEdits.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import {
    gatheringSetName,
    gatheringTierRoute,
    routedOverviewRows,
  } from './gatheringRoutedResultsModel.js';

  let {
    text,
    resultGroups = [],
    // The Routed check's outcome tiers the editor offers, and the stored check their bands read.
    routedOutcomeTiers = [],
    routedCheck = null,
    // Whether the system's results on failure are on, so a failing outcome's set awards.
    failureResults = false,
    managedItemOptions = [],
    onUpdateResultGroups = () => {},
  } = $props();

  const tiers = $derived(Array.isArray(routedOutcomeTiers) ? routedOutcomeTiers : []);
  // Assign offers a named outcome only; a chip names a stored outcome by its label.
  const offered = $derived(tiers.filter((tier) => String(tier?.name ?? '').trim()));
  const labelled = $derived(tiers.map((tier) => ({ ...tier, name: tier.label ?? tier.name })));
  const overview = $derived(
    routedOverviewRows({ tiers, groups: resultGroups, routed: routedCheck, text })
  );
  const routingCopy = $derived({
    empty:
      tiers.length === 0
        ? text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Results.NoRoutedTiers',
            'Define outcome tiers in the gathering check before assigning them to result sets.'
          )
        : text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Results.AssignNoNamedOutcome',
            'Name the gathering check’s outcomes before assigning them.'
          ),
    unreachable: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.SetUnassigned',
      'No outcome awards it'
    ),
    shared: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.SetShared',
      '{count} outcomes are assigned to this set, so editing its results changes what each awards.'
    ),
  });
  const defaultName = (index) => gatheringSetName(null, index, text);

  const addRoutedResultGroup = () => onUpdateResultGroups(addResultGroup(resultGroups));
</script>

<GatheringTaskCard
  class="manager-task-results-card"
  title={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Results.RoutedTitle',
    'Results by outcome'
  )}
  hint={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Results.RoutedHint',
    'Assign each check outcome to the result set it awards. A success outcome with no set is refused; a failing one awards nothing.'
  )}
  data-gathering-task-results="routed"
  data-set-card-scope
>
  {#if tiers.length > 0}
    <RoutingOverview
      rows={overview}
      label={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.OutcomeListLabel',
        'Check outcomes and the result set each is assigned to'
      )}
      connectorLabel={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.OutcomeAwards',
        'awards'
      )}
      data-gathering-routed-tier-list
    />
  {/if}

  {#if resultGroups.length === 0}
    <EmptyState
      compact
      icon="fas fa-gift"
      title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.Empty', 'No result sets yet')}
      hint={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.EmptyHint',
        'Add a result set, then assign the check outcomes that award it.'
      )}
    >
      <Button
        role="dashed"
        fullWidth
        data-gathering-add-result-set="empty"
        data-set-card-remove-fallback
        onclick={addRoutedResultGroup}
      >
        <i class="fas fa-plus" aria-hidden="true"></i>
        <span
          >{text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Results.AddSet',
            'Add result set'
          )}</span
        >
      </Button>
    </EmptyState>
  {:else}
    <RecipeResultsSection
      {resultGroups}
      componentOptions={managedItemOptions}
      idPrefix="gathering-task-"
      routingProvider="check"
      outcomeTierOptions={offered}
      routedOutcomeTiers={labelled}
      outcomeTiersDefined={tiers.length > 0}
      failureResultsAllowed={failureResults}
      tierRouter={gatheringTierRoute}
      {defaultName}
      {routingCopy}
      addsSets={false}
      onChange={onUpdateResultGroups}
    />
    <Button
      role="dashed"
      fullWidth
      data-gathering-add-result-set="footer"
      data-set-card-remove-fallback
      onclick={addRoutedResultGroup}
    >
      <i class="fas fa-plus" aria-hidden="true"></i>
      <span
        >{text('FABRICATE.Admin.Manager.Environment.Tasks.Results.AddSet', 'Add result set')}</span
      >
    </Button>
  {/if}
</GatheringTaskCard>
