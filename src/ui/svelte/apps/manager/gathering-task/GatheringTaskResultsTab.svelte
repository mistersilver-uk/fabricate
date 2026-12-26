<!--
  The gathering task editor's Results tab, by its system's mode: a Simple or routed task's result
  sets, a d100 task's component browser and drop rules, or a Progressive task's ordered steps.
  A Simple task under a check that is on (`simpleAward` other than `noCheck`) draws its Success set
  and, while results on failure are on, its Failure set, each a reserved slot. A d100 task draws
  the same Failure slot below its drop rules while those results are on or it holds a set.
  A system with no mode yet, below the world's upgrade, draws none of them.
  Its readiness warnings (`warnings`, the Validation tab's own rows) lead it in the stacking region;
  the view holds the save-blocking notice above the panel. The system's mode callout follows them,
  before the first card, its Resolution mode button calling `onOpenMode`; a world below the upgrade
  draws none. Result sets are written whole via
  `onUpdateTask`.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import Notice from '../../../components/Notice.svelte';
  import CheckModeCallout from '../checks/CheckModeCallout.svelte';
  import RecipeResultGroupCard from '../recipe/RecipeResultGroupCard.svelte';
  import RecipeResultsSection from '../recipe/RecipeResultsSection.svelte';
  import { uniqueRowKeys } from '../../../components/resultRows.js';
  import { newDraftId } from '../../../util/draftId.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import Well from '../../../components/Well.svelte';
  import GatheringTaskComponentBrowserCard from './GatheringTaskComponentBrowserCard.svelte';
  import GatheringTaskDropsCard from './GatheringTaskDropsCard.svelte';

  let {
    text,
    task,
    taskResolutionMode,
    routedOutcomeTiers = [],
    // `failure`, `noFailure` or `noCheck`: what a Simple task's sets award, from its system's check.
    simpleAward = 'noCheck',
    // Whether the system's results on failure are on, which a d100 task's Failure set reads.
    failureResults = false,
    warnings = [],
    selectedRowId = '',
    rewardRules = null,
    itemCards = [],
    managedItemOptions = [],
    weatherOptions = [],
    timeOfDayOptions = [],
    biomeOptions = [],
    characterModifierLibrary = [],
    searchTerm = $bindable(),
    pageIndex = $bindable(),
    pageSize = $bindable(),
    componentSearchTerm = $bindable(),
    componentTagSearchTerm = $bindable(),
    selectedComponentTags = $bindable(),
    componentPageIndex = $bindable(),
    componentPageSize = $bindable(),
    onUpdateTask = () => {},
    onAddDrop = () => {},
    onSelectDrop = () => {},
    onUpdateDrop = () => {},
    onMoveDrop = () => {},
    onImportDrop = () => {},
    // A step's Edit, which opens its component: its DC is the step's cost.
    onOpenComponent = () => {},
    // The system's script macros and check triggers, which a step's complication sentence names.
    macroOptions = [],
    complicationTriggerOptions = [],
    // The Routed check's outcome tiers, and what opens Gathering settings where the mode is chosen.
    outcomeCount = 0,
    onOpenMode = null,
  } = $props();

  // The engine spends the check's value down the steps in order, each costing its component's
  // DC, and the system's award mode decides where the spend stops.
  const PROGRESSIVE_ORDER_HINT =
    'The check’s value is spent down these steps in order. Each step costs its component’s DC, ' +
    'set on the component, and the award mode on the Checks tab decides where awarding stops and ' +
    'which covered steps are granted.';

  const resultGroups = $derived(Array.isArray(task?.resultGroups) ? task.resultGroups : []);
  const groupKeys = $derived(uniqueRowKeys(resultGroups));
  const dropRows = $derived(Array.isArray(task?.dropRows) ? task.dropRows : []);
  function normalizeRoutedName(value) {
    return String(value || '')
      .trim()
      .toLowerCase();
  }

  const isFailureGroup = (group) => group?.role === 'failure';
  // Tiers match success sets only, so a Failure set named like a tier never counts.
  const successGroups = $derived(resultGroups.filter((group) => !isFailureGroup(group)));
  const routedTierMatches = $derived(
    (Array.isArray(routedOutcomeTiers) ? routedOutcomeTiers : []).map((tier) => {
      const normalizedName = normalizeRoutedName(tier?.name);
      return {
        ...tier,
        matchCount: normalizedName
          ? successGroups.filter((group) => normalizeRoutedName(group?.name) === normalizedName)
              .length
          : 0,
      };
    })
  );
  // A Simple check that is on: the reserved Success slot, unless an older task holds several.
  const simpleSlots = $derived(simpleAward !== 'noCheck' && successGroups.length <= 1);
  // Simple needs exactly one success set, check on or off, so several block every attempt and the
  // intro says that rather than what a pass awards.
  const SEVERAL_SETS_KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintSeveral';
  const severalSets = $derived(successGroups.length > 1);
  const failureGroup = $derived(
    resultGroups.find(isFailureGroup) || { name: '', role: 'failure', results: [] }
  );
  // A d100 task's Failure set shows while results on failure are on, or while it holds one.
  const d100FailureSlot = $derived(failureResults || resultGroups.some(isFailureGroup));
  const SLOT_NAMES = {
    success: 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleSuccess',
    failure: 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleFailure',
  };
  // Only the edited set changes; every other set keeps its place. An absent set is added on its
  // first edit, named as its slot is since a task's sets need names: Success first, Failure last.
  function updateSimpleSlot(slot, nextGroup) {
    const failure = slot === 'failure';
    const role = failure ? { role: 'failure' } : {};
    const index = resultGroups.findIndex((group) => isFailureGroup(group) === failure);
    if (index >= 0) {
      const current = resultGroups[index];
      const next = { ...current, ...nextGroup, id: current.id || nextGroup?.id, ...role };
      updateResultGroups(resultGroups.map((group, at) => (at === index ? next : group)));
      return;
    }
    const name = text(SLOT_NAMES[slot]);
    const added = { id: newDraftId(), results: [], ...nextGroup, ...role };
    added.name = nextGroup?.name || name;
    updateResultGroups(failure ? [...resultGroups, added] : [added, ...resultGroups]);
  }
  // Several success sets keep the list. Its sets take the success places in order; a set it adds
  // follows the last of them, and the Failure set keeps its place.
  function updateSuccessGroups(nextGroups) {
    const queue = [...nextGroups];
    const merged = resultGroups.flatMap((group) => {
      if (isFailureGroup(group)) return [group];
      return queue.length > 0 ? [queue.shift()] : [];
    });
    const after = merged.findLastIndex((group) => !isFailureGroup(group)) + 1;
    merged.splice(after, 0, ...queue);
    updateResultGroups(merged);
  }
  function updateResultGroups(nextGroups) {
    onUpdateTask({ resultGroups: nextGroups });
  }

  function updateRoutedResultGroup(index, nextGroup) {
    updateResultGroups(
      resultGroups.map((group, groupIndex) => (groupIndex === index ? nextGroup : group))
    );
  }

  function addRoutedResultGroup() {
    updateResultGroups([...resultGroups, { id: newDraftId(), name: '', results: [] }]);
  }

  function removeRoutedResultGroup(index) {
    updateResultGroups(resultGroups.filter((_, groupIndex) => groupIndex !== index));
  }
</script>

{#if warnings.length > 0}
  <div class="manager-task-notices" data-notice-position="stack">
    {#each warnings as warning (warning.id)}
      <Notice
        tone="warning"
        title={warning.title}
        data-gathering-routed-no-tiers={warning.id === 'routedTiers' ? '' : undefined}
        data-gathering-task-reward-rule-notice={warning.id === 'rewardRule' ? '' : undefined}
      />
    {/each}
  </div>
{/if}

{#if taskResolutionMode}
  <!-- The tab's heading block: one callout stating the system's mode. -->
  <div class="manager-task-results-heading" data-tab-heading>
    <CheckModeCallout
      activity="gathering"
      mode={taskResolutionMode === 'straight' ? 'simple' : taskResolutionMode}
      {outcomeCount}
      checkOn={simpleAward !== 'noCheck'}
      {onOpenMode}
    />
  </div>
{/if}

{#if (taskResolutionMode === 'straight' || taskResolutionMode === 'simple') && simpleAward !== 'noCheck'}
  <GatheringTaskCard
    class="manager-task-results-card"
    title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleTitle')}
    hint={severalSets
      ? text(SEVERAL_SETS_KEY)
      : simpleAward === 'failure'
        ? text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintFailure')
        : text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintNoFailure')}
    data-gathering-task-results="simple"
    data-gathering-simple-award={simpleAward}
    data-set-card-scope
  >
    {#if simpleSlots}
      <RecipeResultGroupCard
        group={successGroups[0] || { results: [] }}
        componentOptions={managedItemOptions}
        reservedRole="success"
        staticLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleSuccess')}
        onChange={(nextGroup) => updateSimpleSlot('success', nextGroup)}
      />
    {:else}
      <RecipeResultsSection
        resultGroups={successGroups}
        componentOptions={managedItemOptions}
        idPrefix="gathering-task-"
        addsSets={false}
        onChange={updateSuccessGroups}
      />
    {/if}
    {#if simpleAward === 'failure'}
      <RecipeResultGroupCard
        group={failureGroup}
        componentOptions={managedItemOptions}
        failureResultsAllowed
        reservedRole="failure"
        staticLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleFailure')}
        onChange={(nextGroup) => updateSimpleSlot('failure', nextGroup)}
      />
    {/if}
  </GatheringTaskCard>
{:else if taskResolutionMode === 'straight' || taskResolutionMode === 'simple'}
  <GatheringTaskCard
    class="manager-task-results-card"
    title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.Title', 'Results')}
    hint={severalSets
      ? text(SEVERAL_SETS_KEY)
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.StraightHint',
          'Direct gathering awards every item in this one result set without a yield roll.'
        )}
    data-gathering-task-results="straight"
  >
    <RecipeResultsSection
      {resultGroups}
      componentOptions={managedItemOptions}
      idPrefix="gathering-task-"
      addsSets={successGroups.length === 0}
      onChange={updateResultGroups}
    />
  </GatheringTaskCard>
{:else if taskResolutionMode === 'progressive'}
  <GatheringTaskCard
    class="manager-task-results-card"
    title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.Title', 'Results')}
    hint={text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.ProgressiveOrderHint',
      PROGRESSIVE_ORDER_HINT
    )}
    data-gathering-task-results="progressive"
  >
    <RecipeResultsSection
      {resultGroups}
      componentOptions={managedItemOptions}
      idPrefix="gathering-task-"
      progressive
      {onOpenComponent}
      {macroOptions}
      {complicationTriggerOptions}
      onChange={updateResultGroups}
    />
  </GatheringTaskCard>
{:else if taskResolutionMode === 'routed'}
  <GatheringTaskCard
    class="manager-task-results-card"
    title={text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Results.RoutedTitle',
      'Results by check'
    )}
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
            <span class="manager-gathering-routed-tier-name">{tier.name}</span>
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
        title={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Results.Empty',
          'No result sets yet'
        )}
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
          >{text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Results.AddSet',
            'Add result set'
          )}</span
        >
      </Button>
    {/if}
  </GatheringTaskCard>
{:else if taskResolutionMode === 'd100'}
  <GatheringTaskComponentBrowserCard
    {text}
    {itemCards}
    bind:componentSearchTerm
    bind:componentTagSearchTerm
    bind:selectedComponentTags
    bind:componentPageIndex
    bind:componentPageSize
  />

  <!-- A permanent rule, so a neutral callout before the table it explains. -->
  <Callout
    icon="fas fa-calculator"
    text={text(
      'FABRICATE.Admin.Manager.Environment.Tasks.DropCalculationHelp',
      'Final drop chance = base chance + matching drop-level time/weather modifiers. Gathering modifiers affect the d100 roll.'
    )}
    data-gathering-task-drop-formula
  />

  <GatheringTaskDropsCard
    {text}
    {dropRows}
    {selectedRowId}
    {rewardRules}
    {managedItemOptions}
    {weatherOptions}
    {timeOfDayOptions}
    {biomeOptions}
    {characterModifierLibrary}
    bind:searchTerm
    bind:pageIndex
    bind:pageSize
    {onAddDrop}
    {onSelectDrop}
    {onUpdateDrop}
    {onMoveDrop}
    {onImportDrop}
  />

  {#if d100FailureSlot}
    <GatheringTaskCard
      class="manager-task-results-card"
      title={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.D100FailureTitle')}
      hint={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.D100FailureHint')}
      data-gathering-task-results="d100-failure"
      data-set-card-scope
    >
      <RecipeResultGroupCard
        group={failureGroup}
        componentOptions={managedItemOptions}
        failureResultsAllowed={failureResults}
        reservedRole="failure"
        staticLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleFailure')}
        onChange={(nextGroup) => updateSimpleSlot('failure', nextGroup)}
      />
    </GatheringTaskCard>
  {/if}
{:else}
  <!-- A world below the upgrade has no mode, so no result editor: say why, never a blank tab. -->
  <Callout
    icon="fas fa-circle-exclamation"
    text={text(
      'FABRICATE.Admin.Manager.GatheringMode.NotUpgraded',
      'This world has not finished upgrading to the new gathering modes.'
    )}
    data-gathering-not-upgraded=""
  />
{/if}

<style>
  /* The tab panel's own gap spaces the mode callout from the first card, so the callout's Checks
     margin would double it. Whole-global: the callout is another component's root. */
  :global(
    .manager-gathering-task-edit-view
      > .manager-editor-tab-panel
      > [data-tab-heading]
      > .manager-checks-mode-callout
  ) {
    margin-bottom: 0;
  }

  /* The panel is a grid, so a wide heading would widen every card below it. */
  .manager-task-results-heading {
    min-width: 0;
  }

  /* Layout only: each notice is the shared `Notice` and states its own appearance. */
  .manager-task-notices {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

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
