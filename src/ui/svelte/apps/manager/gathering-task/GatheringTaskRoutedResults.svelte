<!--
  A Routed gathering task's result sets on its Results tab. The check's outcomes lead, read-only in
  `RoutingOverview`, each with its band and the set it is assigned to, or why it awards none. Each
  set follows in `RecipeResultsSection` under check routing, where Assign is the one control that
  assigns an outcome to a set: an outcome belongs to one set, so assigning it moves it here, and
  an outcome with no name, or a failing one while results on failure are off, is not offered. A
  Failure set kept from another mode is never drawn as a set: a notice counts its results and removes it.
  Sets are written whole through `onUpdateResultGroups`, the Failure set kept in its place.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import Notice from '../../../components/Notice.svelte';
  import RoutingOverview from '../../../components/RoutingOverview.svelte';
  import RecipeResultsSection from '../recipe/RecipeResultsSection.svelte';
  import { fill } from '../../../../../utils/fillPlaceholders.js';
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
    // Every outcome of the Routed check's active list, the stored check, and the task's base DC.
    routedOutcomeTiers = [],
    routedCheck = null,
    baseDc = null,
    // Whether the system's results on failure are on, so a failing outcome's set awards.
    failureResults = false,
    managedItemOptions = [],
    onUpdateResultGroups = () => {},
  } = $props();

  const tiers = $derived(Array.isArray(routedOutcomeTiers) ? routedOutcomeTiers : []);
  const isFailureSet = (group) => group?.role === 'failure';
  // The router never reads a Failure set, so it is neither listed with the sets nor assignable.
  const sets = $derived(resultGroups.filter((group) => !isFailureSet(group)));
  const heldFailure = $derived(resultGroups.find(isFailureSet) ?? null);
  const named = (tier) => String(tier?.name ?? '').trim() !== '';
  // Assign offers a named outcome, a failing one only while results on failure are on.
  const offered = $derived(tiers.filter((tier) => named(tier) && (tier.success || failureResults)));
  const unnamedOutcome = $derived(
    text('FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedOutcome', 'Unnamed outcome')
  );
  const labelled = $derived(
    tiers.map((tier) => ({
      ...tier,
      name: named(tier) ? (tier.label ?? tier.name) : unnamedOutcome,
    }))
  );
  const overview = $derived(
    routedOverviewRows({
      tiers,
      groups: sets,
      routed: routedCheck,
      baseDc,
      failureResults,
      text,
    })
  );
  const routingCopy = $derived({
    empty:
      tiers.length === 0
        ? text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Results.NoRoutedTiers',
            'Define the gathering check’s outcomes before assigning them to result sets.'
          )
        : text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Results.AssignNoNamedOutcome',
            'Name the gathering check’s outcomes before assigning them.'
          ),
    unreachable: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.SetUnassigned',
      'No outcome awards it'
    ),
    deleted: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.DeletedOutcome',
      'Deleted outcome'
    ),
    sharedChip: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.SharedChip',
      'Also assigned to {sets}, so a roll on it is refused'
    ),
    shared: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.SetShared',
      '{count} outcomes are assigned to this set, so editing its results changes what each awards.'
    ),
  });
  const defaultName = (index) => gatheringSetName(null, index, text);

  // The sets' edits, with the Failure set kept where it stood.
  function updateSets(nextSets) {
    const queue = [...nextSets];
    const merged = resultGroups.flatMap((group) => {
      if (isFailureSet(group)) return [group];
      return queue.length > 0 ? [queue.shift()] : [];
    });
    const after = merged.findLastIndex((group) => !isFailureSet(group)) + 1;
    merged.splice(after, 0, ...queue);
    onUpdateResultGroups(merged);
  }
  const addRoutedResultGroup = () => updateSets(addResultGroup(sets));
  // The held set's result count, in the line's none, one or many form.
  const heldFailureText = $derived.by(() => {
    const count = Array.isArray(heldFailure?.results) ? heldFailure.results.length : 0;
    if (count === 0) {
      return text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureNone',
        'Routed awards the set each outcome is assigned to. This one was kept from another mode, with no results, and stays saved until you remove it.'
      );
    }
    if (count === 1) {
      return text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureOne',
        'Routed awards the set each outcome is assigned to. This one was kept from another mode, with 1 result, and stays saved until you remove it.'
      );
    }
    const many = text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureMany',
      'Routed awards the set each outcome is assigned to. This one was kept from another mode, with {count} results, and stays saved until you remove it.'
    );
    return fill(many, { count });
  });
  const removeHeldFailure = () =>
    onUpdateResultGroups(resultGroups.filter((group) => !isFailureSet(group)));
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

  {#if sets.length === 0}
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
      resultGroups={sets}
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
      onChange={updateSets}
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

  {#if heldFailure}
    <Notice
      tone="warning"
      title={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.HeldFailureTitle',
        'Failure set not used'
      )}
      detail={heldFailureText}
      action={{
        label: text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.RemoveHeldFailure',
          'Remove Failure set'
        ),
        onClick: removeHeldFailure,
      }}
      data-gathering-routed-held-failure
    />
  {/if}
</GatheringTaskCard>
