<!--
  The gathering task editor's Results tab, by its system's mode: a Simple or routed task's result
  sets, a d100 task's component browser, how its drop rules are read and the rules, or a Progressive task's
  Award steps (`GatheringTaskAwardSteps`), which draws a Progressive task still holding several
  sets from another mode as result sets, to be cut down to one, under its heading and switch.
  Its `failure` section is a d100 task's Failure tab, `GatheringTaskFailureTab`, sharing the slot writer.
  A Simple task under a check that is on (`simpleAward` other than `noCheck`) draws its Success set
  and, while results on failure are on, its Failure set, each a reserved slot. A d100 task draws
  the same Failure slot on its Failure tab while those results are on or it holds a set.
  A system with no mode yet, below the world's upgrade, draws none of them.
  Its readiness warnings (`warnings`, the Validation tab's own rows) lead it in the stacking region;
  a d100 task whose system cannot fail holds its Failure set and ties there in one notice instead.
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
  import RecipeResultsSection from '../recipe/RecipeResultsSection.svelte';
  import { newDraftId } from '../../../util/draftId.js';
  import {
    complicationMacroNames,
    complicationTriggerLabels,
  } from '../complicationVocabularies.js';
  import GatheringTaskAwardSteps from './GatheringTaskAwardSteps.svelte';
  import GatheringTaskRoutedResults from './GatheringTaskRoutedResults.svelte';
  import GatheringTaskSimpleResults from './GatheringTaskSimpleResults.svelte';
  import GatheringTaskDropRuleNotes from './GatheringTaskDropRuleNotes.svelte';
  import GatheringTaskDropRows from './GatheringTaskDropRows.svelte';
  import GatheringTaskFailureTab from './GatheringTaskFailureTab.svelte';
  import GatheringTaskHeldFailureNotice from './GatheringTaskHeldFailureNotice.svelte';
  import { failureEventsOf } from './gatheringFailureTab.js';

  let {
    text,
    task,
    // `results`, or `failure` for a d100 task's Failure tab, which `failureRoutes` says it may draw.
    section = 'results',
    failureRoutes = null,
    // The system's events a failure may tie to, and what opens the gathering check.
    eventOptions = [],
    onOpenCheck = null,
    onOpenEvents = null,
    taskResolutionMode,
    routedOutcomeTiers = [],
    // `failure`, `noFailure` or `noCheck`: what a Simple task's sets award, from its system's check.
    simpleAward = 'noCheck',
    // Whether the system's results on failure are on, which a d100 task's Failure set reads.
    failureResults = false,
    warnings = [],
    // Why a held d100 Failure set stops every attempt (`currencyOff`, `currencyUnitMissing` or
    // `amount`), or empty while it stops none.
    heldBlock = '',
    selectedRowId = '',
    rewardRules = null,
    // The system's gathering check, whose failure rule decides which faces drop nothing.
    gatheringCheck = null,
    managedItemOptions = [],
    // The system's components' trimmed tags, `{ id, tags }`, which a drop rule's search reads.
    componentTagOptions = [],
    // What a result set's rows offer, a currency beside a component; never a drop row or a step.
    resultKinds = null,
    // The drop rules' chance-modifier editor, from `createDropModifierEditor`.
    modifierEditor = null,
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

  const resultGroups = $derived(Array.isArray(task?.resultGroups) ? task.resultGroups : []);
  // A Progressive task spends one set; several, kept from another mode, are drawn as sets.
  const awardSteps = $derived(
    resultGroups.filter((group) => group && group.role !== 'failure').length <= 1
  );
  const dropRows = $derived(Array.isArray(task?.dropRows) ? task.dropRows : []);
  const isFailureGroup = (group) => group?.role === 'failure';
  const failureGroup = $derived(
    resultGroups.find(isFailureGroup) || { name: '', role: 'failure', results: [] }
  );
  const failureTab = $derived(
    section === 'failure' && taskResolutionMode === 'd100' && Boolean(failureRoutes)
  );
  const ties = $derived(failureEventsOf(task));
  // The warnings the held notice tells in their place.
  const HELD_WARNINGS = new Set(['failureUnread', 'failureHeldBlocks']);
  // A d100 system that can never fail reads none of the task's failure data: one notice holds it.
  const heldD100 = $derived(
    taskResolutionMode === 'd100' &&
      !failureRoutes &&
      (failureGroup.results?.length > 0 || ties.length > 0)
  );
  const shownWarnings = $derived(
    heldD100 ? warnings.filter((warning) => !HELD_WARNINGS.has(warning.id)) : warnings
  );
  function removeHeldD100() {
    onUpdateTask({
      resultGroups: resultGroups.filter((group) => !isFailureGroup(group)),
      failureEvents: [],
    });
  }
  const SLOT_NAMES = {
    success: 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleSuccess',
    failure: 'FABRICATE.Admin.Manager.Environment.Tasks.Results.FailureSet',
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
  // The edited success set in its place, or added first, named as a Success slot is.
  function withSet(next) {
    const index = resultGroups.findIndex((group) => group && !isFailureGroup(group));
    if (index >= 0) return resultGroups.map((group, at) => (at === index ? next : group));
    const name = next?.name || text(SLOT_NAMES.success, 'Success');
    return [{ ...next, id: next?.id || newDraftId(), name }, ...resultGroups];
  }
  function updateResultGroups(nextGroups) {
    onUpdateTask({ resultGroups: nextGroups });
  }
</script>

{#if (shownWarnings.length > 0 || heldD100) && !failureTab}
  <div class="manager-task-notices" data-notice-position="stack">
    {#if heldD100}
      <GatheringTaskHeldFailureNotice
        {text}
        group={failureGroup}
        reason="cannotFail"
        ties={ties.length}
        blocks={heldBlock}
        onRemove={removeHeldD100}
      />
    {/if}
    {#each shownWarnings as warning (warning.id)}
      <Notice
        tone="warning"
        title={warning.title}
        data-gathering-routed-no-tiers={warning.id === 'routedTiers' ? '' : undefined}
        data-gathering-task-reward-rule-notice={warning.id === 'rewardRule' ? '' : undefined}
      />
    {/each}
  </div>
{/if}

{#if taskResolutionMode && !failureTab}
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

{#if failureTab}
  <GatheringTaskFailureTab
    {text}
    {task}
    routes={failureRoutes}
    {failureGroup}
    holdsFailure={failureGroup.results?.length > 0}
    {failureResults}
    {managedItemOptions}
    {eventOptions}
    modifierMode={rewardRules?.dropModifierMode}
    onUpdateSlot={updateSimpleSlot}
    {onUpdateTask}
    {onOpenCheck}
    {onOpenEvents}
    {resultKinds}
  />
{:else if taskResolutionMode === 'straight' || taskResolutionMode === 'simple'}
  <GatheringTaskSimpleResults
    {text}
    {resultGroups}
    {simpleAward}
    {failureGroup}
    {managedItemOptions}
    {resultKinds}
    onUpdateSlot={updateSimpleSlot}
    onUpdateResultGroups={updateResultGroups}
  />
{:else if taskResolutionMode === 'progressive'}
  <div data-gathering-task-results="progressive">
    <GatheringTaskAwardSteps
      {task}
      system={{ gatheringCraftingCheck: gatheringCheck }}
      componentOptions={managedItemOptions}
      macroNames={complicationMacroNames(macroOptions)}
      triggerLabels={complicationTriggerLabels(complicationTriggerOptions, 'gathering')}
      onChangeSet={(next) => updateResultGroups(withSet(next))}
      {onUpdateTask}
      {onOpenComponent}
      sets={awardSteps ? null : severalSets}
    />
  </div>
{:else if taskResolutionMode === 'routed'}
  <GatheringTaskRoutedResults
    {text}
    {resultGroups}
    {routedOutcomeTiers}
    routedCheck={gatheringCheck?.routed ?? null}
    baseDc={gatheringBaseDc(gatheringCheck?.routed, task)}
    {failureResults}
    {managedItemOptions}
    {resultKinds}
    onUpdateResultGroups={updateResultGroups}
  />
{:else if taskResolutionMode === 'd100'}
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

<!-- A Progressive task still holding several success sets from another mode, as result sets. -->
{#snippet severalSets()}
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
{/snippet}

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
