<!-- Svelte 5 runes mode -->
<!--
  The gathering task editor: a fixed tab strip over one scrolling tab panel — Overview, Results
  and Validation, each in `gathering-task/`. The tab is the caller's
  (`activeTab`, `onTabChange`). The lists' searches, pages and tag picks live here, so they survive
  a tab switch. One readiness reading feeds the Validation tab, its marks and the Results notices.
-->
<script>
  import { isGatheringRunMode } from '../../../../systems/gatheringTaskModes.js';
  import { permitsFailureResults } from '../../../../utils/failureResultPolicy.js';
  import EmptyState from '../../components/EmptyState.svelte';
  import Notice from '../../components/Notice.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import GatheringTaskEditorTabs from './gathering-task/GatheringTaskEditorTabs.svelte';
  import GatheringTaskOverviewTab from './gathering-task/GatheringTaskOverviewTab.svelte';
  import GatheringTaskResultsTab from './gathering-task/GatheringTaskResultsTab.svelte';
  import GatheringTaskValidationTab from './gathering-task/GatheringTaskValidationTab.svelte';
  import {
    gatheringTaskIssueTab,
    gatheringTaskValidation,
  } from './gathering-task/gatheringTaskReadiness.js';
  import { taskTabFor } from './gathering-task/gatheringTaskTabs.js';
  import { focusValidationTarget } from './validationFocus.js';
  import { announceValidationOutcome } from './validationAnnouncement.js';

  let {
    task = null,
    activeTab = 'overview',
    staminaEnabled = false,
    nodeEconomy = null,
    // The task studio: the system's mode (null until the world is upgraded), the saved task's
    // switch-on readiness after a mode conversion switched it off, the Routed success tiers, and
    // `openModeSettings`.
    studio = null,
    // The system's gathering check; its routed half, or `checkConfig` where given, has the
    // evaluation that picks the override field, and the Preview-as roster and lookup its Player
    // sees line resolves with.
    gatheringCheck = null,
    checkConfig = undefined,
    previewActors = [],
    resolvePreviewCharacter = () => null,
    // The header Save's own evaluation, `{ valid, errors }`: its errors are the blocking rows.
    validation = null,
    itemCards = [],
    managedItemOptions = [],
    // The system's weather and time-of-day settings: each kind's switch and its values.
    conditionSettings = null,
    biomeOptions = [],
    selectedDropId = '',
    rewardRules = null,
    characterModifierLibrary = [],
    // The system's one check-modifier catalogue and the gathering check's selection over it.
    // Deliberately not `characterModifierLibrary` above: that is the d100
    // percentage-point library, a different concept with different arithmetic. The picker
    // renders only under `bySubject`.
    checkModifierOptions = [],
    gatheringModifierPolicy = 'addAll',
    gatheringModifierMaxPicks = null,
    // The gathering check's DEFAULT eligible set, so the picker can NAME what this task
    // inherits when it has authored no pick of its own.
    gatheringModifierDefaultIds = [],
    environmentOptions = [],
    onPickImagePath = null,
    onTabChange = () => {},
    onUpdateTask = () => {},
    onSelectDrop = () => {},
    onAddDrop = () => {},
    onUpdateDrop = () => {},
    onMoveDrop = () => {},
    onImportDrop = () => {},
    // A Progressive step's Edit, which opens its component's editor.
    onOpenComponent = () => {},
    // The system's script macros and check triggers a Progressive step's complications name.
    macroOptions = [],
    complicationTriggerOptions = [],
  } = $props();

  const systemMode = $derived(studio?.mode ?? null);
  const taskSwitchOff = $derived(studio?.switchOff ?? null);
  const routedTiers = $derived(studio?.routedTiers ?? []);
  const taskResolutionMode = $derived(isGatheringRunMode(systemMode) ? systemMode : null);

  // The route change that switches the task unmounts this view, so it is these lists' reset.
  let searchTerm = $state('');
  let pageIndex = $state(0);
  let pageSize = $state(5);
  let componentSearchTerm = $state('');
  let componentTagSearchTerm = $state('');
  let selectedComponentTags = $state([]);
  let componentPageIndex = $state(0);
  let componentPageSize = $state(6);

  const routedCheck = $derived(checkConfig ?? gatheringCheck?.routed ?? null);
  // The check this task's mode reads a difficulty from: Routed's, or Simple's while it is on.
  const taskCheck = $derived.by(() => {
    if (taskResolutionMode !== 'simple') return routedCheck;
    return gatheringCheck?.enabled === true ? (gatheringCheck?.simple ?? null) : null;
  });
  // What a Simple task's sets award: the Failure set only with the check on and results on failure.
  const simpleAward = $derived.by(() => {
    if (gatheringCheck?.enabled !== true) return 'noCheck';
    return permitsFailureResults(gatheringCheck?.failureResultPolicy) ? 'failure' : 'noFailure';
  });
  const outcomeCount = $derived.by(() => {
    const key = routedCheck?.type === 'fixed' ? 'fixedOutcomes' : 'relativeOutcomes';
    return Array.isArray(routedCheck?.[key]) ? routedCheck[key].length : 0;
  });
  const dropRows = $derived(Array.isArray(task?.dropRows) ? task.dropRows : []);
  const selectedDrop = $derived(
    dropRows.find((row) => row.id === selectedDropId) || dropRows[0] || null
  );

  const readiness = $derived(
    gatheringTaskValidation(
      {
        task,
        mode: taskResolutionMode,
        validation,
        routedOutcomeTiers: routedTiers,
        rewardRules,
        switchedOff: Boolean(taskSwitchOff),
        checkConfig: taskCheck,
        toolLibrary: studio ? studio.tools : null,
        failureResults: permitsFailureResults(gatheringCheck?.failureResultPolicy),
        consumedCatalogue: studio ? studio.consumedCatalogue : null,
        gatheringCheck,
        managedItemOptions,
      },
      text
    )
  );

  // The row action's three seats: this editor's root, the route-only fallback, and the live region.
  let editorRoot = $state(null);
  let tabPanel = $state(null);
  let issueAnnouncement = $state('');

  /** A validation row's action: the host's tab is written FIRST, so the focus move finds its panel. */
  function selectIssue(targetTab, focusTarget) {
    const route = taskTabFor(gatheringTaskIssueTab(targetTab), taskResolutionMode);
    if (route) onTabChange(route.id);
    announceValidationOutcome({
      root: editorRoot,
      routeLabel: route ? text(route.labelKey, route.label) : '',
      focus: () => focusValidationTarget(editorRoot, focusTarget),
      fallbackPanel: tabPanel,
      announce: (sentence) => {
        issueAnnouncement = sentence;
      },
    });
  }

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }
</script>

<main
  class="manager-main manager-gathering-task-edit-view"
  aria-label={text('FABRICATE.Admin.Manager.Environment.Tasks.EditTitle', 'Edit gathering task')}
  data-gathering-task-editor
  bind:this={editorRoot}
>
  <!-- The row action's live region, outside the tab chain its own route change re-renders. -->
  <div
    class="visually-hidden"
    role="status"
    aria-live="polite"
    data-gathering-task-issue-announcement
  >
    {#if issueAnnouncement}{issueAnnouncement}{/if}
  </div>
  {#if task}
    <GatheringTaskEditorTabs
      {activeTab}
      mode={taskResolutionMode}
      dropCount={dropRows.length}
      badges={{ validation: readiness.marks }}
      onSelect={onTabChange}
    />
    <!-- The blocking notice's page position, outside the scroller so it stays in view. -->
    {#if activeTab === 'results' && readiness.blockingNotice}
      <div class="manager-editor-notice-position" data-notice-position="page">
        <Notice
          blocking
          tone="danger"
          title={readiness.blockingNotice}
          action={{
            label: text(
              'FABRICATE.Admin.Manager.Environment.Tasks.Validation.Review',
              'Review in Validation'
            ),
            onClick: () => onTabChange('validation'),
          }}
          data-gathering-task-results-validation
        />
      </div>
    {/if}
    <div
      class="manager-editor-tab-panel manager-gathering-task-panel"
      role="tabpanel"
      id={`gathering-task-panel-${activeTab}`}
      aria-labelledby={`gathering-task-tab-${activeTab}`}
      tabindex="-1"
      data-keyboard-focus="true"
      data-gathering-task-panel={activeTab}
      bind:this={tabPanel}
    >
      {#if activeTab === 'validation'}
        <GatheringTaskValidationTab {text} validation={readiness} onSelectIssue={selectIssue} />
      {:else if activeTab === 'results'}
        <GatheringTaskResultsTab
          {text}
          {task}
          {taskResolutionMode}
          routedOutcomeTiers={routedTiers}
          {simpleAward}
          failureResults={permitsFailureResults(gatheringCheck?.failureResultPolicy)}
          {outcomeCount}
          onOpenMode={studio?.openModeSettings ?? null}
          warnings={readiness.warnings}
          selectedRowId={selectedDrop?.id || ''}
          {rewardRules}
          {itemCards}
          {managedItemOptions}
          weatherOptions={conditionSettings?.weather?.values ?? []}
          timeOfDayOptions={conditionSettings?.timeOfDay?.values ?? []}
          {biomeOptions}
          {characterModifierLibrary}
          bind:searchTerm
          bind:pageIndex
          bind:pageSize
          bind:componentSearchTerm
          bind:componentTagSearchTerm
          bind:selectedComponentTags
          bind:componentPageIndex
          bind:componentPageSize
          {onUpdateTask}
          {onAddDrop}
          {onSelectDrop}
          {onUpdateDrop}
          {onMoveDrop}
          {onImportDrop}
          {onOpenComponent}
          {macroOptions}
          {complicationTriggerOptions}
        />
      {:else}
        <GatheringTaskOverviewTab
          {text}
          {task}
          switchOff={taskSwitchOff}
          {nodeEconomy}
          {environmentOptions}
          {taskResolutionMode}
          {staminaEnabled}
          checkConfig={taskCheck}
          {previewActors}
          {resolvePreviewCharacter}
          {conditionSettings}
          {biomeOptions}
          {characterModifierLibrary}
          {checkModifierOptions}
          {gatheringModifierPolicy}
          {gatheringModifierMaxPicks}
          {gatheringModifierDefaultIds}
          toolsLibrary={studio?.toolsLibrary ?? []}
          consumedCatalogue={studio?.consumedCatalogue ?? null}
          {onPickImagePath}
          {onUpdateTask}
        />
      {/if}
    </div>
  {:else}
    <EmptyState
      icon="fas fa-list-check"
      title={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.SelectTask',
        'Select a gathering task'
      )}
    />
  {/if}
</main>

<style>
  /* The panel scrolls the card stack the view's own grid used to: rows sized to each card. */
  .manager-gathering-task-panel {
    display: grid;
    grid-auto-rows: auto;
    gap: var(--fab-space-3);
  }
</style>
