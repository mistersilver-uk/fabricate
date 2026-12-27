<!--
  A Routed gathering task's result sets on its Results tab: the check's tiers, each with how many
  sets other than the Failure set the engine's router finds for it, then every set, each written
  whole through `onUpdateResultGroups`, with a set added or removed the same way.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import Well from '../../../components/Well.svelte';
  import RecipeResultGroupCard from '../recipe/RecipeResultGroupCard.svelte';
  import { uniqueRowKeys } from '../../../components/resultRows.js';
  import { routedTierMatches as routedTierMatchesFor } from '../../../../../systems/gatheringRoutedGroups.js';
  import { newDraftId } from '../../../util/draftId.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';

  let {
    text,
    resultGroups = [],
    // The Routed check's outcome tiers the editor offers.
    routedOutcomeTiers = [],
    managedItemOptions = [],
    onUpdateResultGroups = () => {},
  } = $props();

  const groupKeys = $derived(uniqueRowKeys(resultGroups));
  // How many success sets each tier names, by the engine's router.
  const routedTierMatches = $derived(routedTierMatchesFor(resultGroups, routedOutcomeTiers));

  function updateRoutedResultGroup(index, nextGroup) {
    onUpdateResultGroups(
      resultGroups.map((group, groupIndex) => (groupIndex === index ? nextGroup : group))
    );
  }

  function addRoutedResultGroup() {
    onUpdateResultGroups([...resultGroups, { id: newDraftId(), name: '', results: [] }]);
  }

  function removeRoutedResultGroup(index) {
    onUpdateResultGroups(resultGroups.filter((_, groupIndex) => groupIndex !== index));
  }
</script>

<GatheringTaskCard
  class="manager-task-results-card"
  title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.RoutedTitle', 'Results by check')}
  hint={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Results.RoutedHint',
    'Name each result set after a gathering-check tier. Matching ignores surrounding spaces and letter case.'
  )}
  data-gathering-task-results="routed"
  data-set-card-scope
>
  {#if routedTierMatches.length > 0}
    <!-- Each tier is a well, so the list states its roles rather than taking them from tags. -->
    <div class="manager-gathering-routed-tier-list" role="list" data-gathering-routed-tier-list>
      {#each routedTierMatches as tier (tier.id)}
        <Well
          role="listitem"
          class={`manager-gathering-routed-tier ${tier.matchCount === 1 ? 'is-matched' : 'is-mismatched'}`}
          data-gathering-routed-tier-status={tier.id}
          data-match-count={tier.matchCount}
        >
          <i
            class={tier.matchCount === 1 ? 'fas fa-check-circle' : 'fas fa-triangle-exclamation'}
            aria-hidden="true"
          ></i>
          <span class="manager-gathering-routed-tier-name">{tier.label}</span>
          <Chip tone={tier.matchCount === 1 ? 'positive' : 'warning'}>
            {tier.matchCount === 1
              ? text('FABRICATE.Admin.Manager.Environment.Tasks.Results.Matched', 'Matched')
              : text(
                  'FABRICATE.Admin.Manager.Environment.Tasks.Results.MatchCount',
                  '{count} matching sets'
                ).replace('{count}', tier.matchCount)}
          </Chip>
        </Well>
      {/each}
    </div>
  {/if}

  {#if resultGroups.length === 0}
    <EmptyState
      compact
      icon="fas fa-gift"
      title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.Empty', 'No result sets yet')}
      hint={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.EmptyHint',
        'Add a named set for each gathering-check tier that can produce results.'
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
    <ul class="manager-recipe-result-groups">
      {#each resultGroups as group, index (groupKeys[index])}
        <li class="manager-recipe-result-group-item">
          <RecipeResultGroupCard
            {group}
            componentOptions={managedItemOptions}
            onChange={(nextGroup) => updateRoutedResultGroup(index, nextGroup)}
            onRemove={() => removeRoutedResultGroup(index)}
          />
        </li>
      {/each}
    </ul>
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

<style>
  .manager-gathering-routed-tier-list {
    display: grid;
    gap: var(--fab-space-2);
  }

  /* `:global()` because `Well` writes each tier row. */
  .manager-gathering-routed-tier-list > :global(.manager-gathering-routed-tier) {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-gathering-routed-tier-name {
    flex: 1 1 auto;
    min-width: 0;
    font-weight: 600;
  }

  .manager-gathering-routed-tier-list > :global(.manager-gathering-routed-tier.is-matched > i) {
    color: var(--fab-success-text);
  }

  .manager-gathering-routed-tier-list > :global(.manager-gathering-routed-tier.is-mismatched > i) {
    color: var(--fab-warning-text);
  }
</style>
