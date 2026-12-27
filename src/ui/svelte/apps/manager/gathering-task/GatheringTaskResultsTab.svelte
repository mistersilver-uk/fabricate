<!--
  The gathering task editor's Results tab, by its system's mode: a Simple or routed task's result
  sets, a d100 task's component browser, how its drop rules are read and the rules, or a Progressive task's ordered steps.
  A Simple task under a check that is on (`simpleAward` other than `noCheck`) draws its Success set
  and, while results on failure are on, its Failure set, each a reserved slot. A d100 task draws
  the same Failure slot below its drop rules while those results are on or it holds a set.
  A system with no mode yet, below the world's upgrade, draws none of them.
  Its readiness warnings (`warnings`, the Validation tab's own rows) lead it in the stacking region;
  the view holds the save-blocking notice above the panel. The system's mode callout follows them,
  before the first card, its Resolution mode button calling `onOpenMode`; a world below the upgrade
  draws none. Result sets are written whole via
  `onUpdateTask`. The Simple and Routed sets are drawn by `GatheringTaskSimpleResults` and
  `GatheringTaskRoutedResults`.
-->
<script>
  import { tick } from 'svelte';

  import { gatheringBaseDc } from '../../../../../systems/gatheringCheckTarget.js';
  import Callout from '../../../components/Callout.svelte';
  import Notice from '../../../components/Notice.svelte';
  import CheckModeCallout from '../checks/CheckModeCallout.svelte';
  import RecipeResultGroupCard from '../recipe/RecipeResultGroupCard.svelte';
  import RecipeResultsSection from '../recipe/RecipeResultsSection.svelte';
  import { newDraftId } from '../../../util/draftId.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import GatheringTaskRoutedResults from './GatheringTaskRoutedResults.svelte';
  import GatheringTaskSimpleResults from './GatheringTaskSimpleResults.svelte';
  import GatheringTaskComponentBrowserCard from './GatheringTaskComponentBrowserCard.svelte';
  import GatheringTaskDropRuleNotes from './GatheringTaskDropRuleNotes.svelte';
  import GatheringTaskDropRows from './GatheringTaskDropRows.svelte';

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
    // The system's gathering check, whose failure rule decides which faces drop nothing.
    gatheringCheck = null,
    itemCards = [],
    managedItemOptions = [],
    // The system's components' trimmed tags, `{ id, tags }`, which a drop rule's search reads.
    componentTagOptions = [],
    // The drop rules' chance-modifier editor, from `createDropModifierEditor`.
    modifierEditor = null,
    componentSearchTerm = $bindable(),
    componentTagSearchTerm = $bindable(),
    selectedComponentTags = $bindable(),
    componentPageIndex = $bindable(),
    componentPageSize = $bindable(),
    onUpdateTask = () => {},
    onAddDrop = () => {},
    onSelectDrop = () => {},
    onUpdateDrop = () => {},
    onDeleteDrop = () => {},
    onDuplicateDrop = () => {},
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
  const dropRows = $derived(Array.isArray(task?.dropRows) ? task.dropRows : []);
  const isFailureGroup = (group) => group?.role === 'failure';
  const failureGroup = $derived(
    resultGroups.find(isFailureGroup) || { name: '', role: 'failure', results: [] }
  );
  // A d100 task's Failure set shows while results on failure are on, or while it holds one with
  // a result.
  const d100FailureSlot = $derived(failureResults || failureGroup.results?.length > 0);
  const SLOT_NAMES = {
    success: 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleSuccess',
    failure: 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleFailure',
  };
  // Only the edited set changes; every other set keeps its place. An absent set is added on its
  // first edit, named as its slot is since a task's sets need names: Success first, Failure last.
  // An emptied Failure set is removed, so a task holds one only while it has results.
  function updateSimpleSlot(slot, nextGroup) {
    const failure = slot === 'failure';
    const role = failure ? { role: 'failure' } : {};
    const index = resultGroups.findIndex((group) => isFailureGroup(group) === failure);
    if (failure && !(nextGroup?.results?.length > 0)) {
      if (index >= 0) removeFailureSet(index);
      return;
    }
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
  // While results on failure are off the slot goes with the set, so focus moves to the panel.
  async function removeFailureSet(index) {
    const slotStays = taskResolutionMode === 'd100' ? failureResults : simpleAward === 'failure';
    const panel = document.activeElement?.closest?.('[data-gathering-task-panel]') ?? null;
    updateResultGroups(resultGroups.filter((_, at) => at !== index));
    if (slotStays || !panel) return;
    await tick();
    panel.focus();
  }
  function updateResultGroups(nextGroups) {
    onUpdateTask({ resultGroups: nextGroups });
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

{#if taskResolutionMode === 'straight' || taskResolutionMode === 'simple'}
  <GatheringTaskSimpleResults
    {text}
    {resultGroups}
    {simpleAward}
    {failureGroup}
    {managedItemOptions}
    onUpdateSlot={updateSimpleSlot}
    onUpdateResultGroups={updateResultGroups}
  />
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
  <GatheringTaskRoutedResults
    {text}
    {resultGroups}
    {routedOutcomeTiers}
    routedCheck={gatheringCheck?.routed ?? null}
    baseDc={gatheringBaseDc(gatheringCheck?.routed, task)}
    {failureResults}
    {managedItemOptions}
    onUpdateResultGroups={updateResultGroups}
  />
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

  <GatheringTaskDropRuleNotes {text} {rewardRules} />

  <GatheringTaskDropRows
    {text}
    {task}
    {dropRows}
    {selectedRowId}
    {rewardRules}
    {gatheringCheck}
    {managedItemOptions}
    componentTags={componentTagOptions}
    {modifierEditor}
    {onUpdateTask}
    {onAddDrop}
    {onSelectDrop}
    {onUpdateDrop}
    {onDeleteDrop}
    {onDuplicateDrop}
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
</style>
