<!-- Svelte 5 runes mode -->
<!--
  The gathering task editor: a fixed tab strip over one scrolling tab panel — Overview, Results
  (a d100 task's Drops, then Failure while its system can fail an attempt) and Validation, each in
  `gathering-task/`. The tab is the caller's
  (`activeTab`, `onTabChange`). The lists' searches, pages and tag picks live here, so they survive
  a tab switch. One readiness reading feeds the Validation tab, its marks and the Results notices.
-->
<script>
  import { gatheringSetShape } from '../../../../systems/gatheringResultGroups.js';
  import { isGatheringRunMode } from '../../../../systems/gatheringTaskModes.js';
  import { permitsFailureResults } from '../../../../utils/failureResultPolicy.js';
  import EmptyState from '../../components/EmptyState.svelte';
  import Notice from '../../components/Notice.svelte';
  import { recipeResultKinds } from '../../components/resultRows.js';
  import { localize } from '../../util/foundryBridge.js';
  import GatheringTaskEditorTabs from './gathering-task/GatheringTaskEditorTabs.svelte';
  import GatheringTaskOverviewTab from './gathering-task/GatheringTaskOverviewTab.svelte';
  import GatheringTaskResultsTab from './gathering-task/GatheringTaskResultsTab.svelte';
  import { d100FailureRoutes, failureTabCount } from './gathering-task/gatheringFailureTab.js';
  import GatheringTaskValidationTab from './gathering-task/GatheringTaskValidationTab.svelte';
  import { resultRowTarget } from './gathering-task/gatheringTaskCurrencyRows.js';
  import {
    gatheringTaskIssueTab,
    gatheringTaskValidation,
  } from './gathering-task/gatheringTaskReadiness.js';
  import { resultTabCount, taskTabFor } from './gathering-task/gatheringTaskTabs.js';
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
    managedItemOptions = [],
    // The system's weather and time-of-day settings: each kind's switch and its values.
    conditionSettings = null,
    biomeOptions = [],
    // The selected drop rule, which an opened row is, and the editor its body draws.
    selectedDropId = '',
    dropModifierEditor = null,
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
    onDeleteDrop = () => {},
    onDuplicateDrop = () => {},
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

  const routedCheck = $derived(checkConfig ?? gatheringCheck?.routed ?? null);
  // The check this task's mode reads a difficulty from: Routed's, or Simple's while it is on.
  const taskCheck = $derived.by(() => {
    if (taskResolutionMode !== 'simple') return routedCheck;
    return gatheringCheck?.enabled === true ? (gatheringCheck?.simple ?? null) : null;
  });
  // What a Simple task's sets award: the Failure set only with the check on and results on failure.
  // A result set's rows offer a currency, as a recipe's do, while the system takes part in currency;
  // a held currency row then says that it stops every attempt, which a recipe's row does not.
  // A bare row's `or…` turns it into a choice where the one rule lets the mode's sets hold one.
  const resultKinds = $derived({
    ...recipeResultKinds({
      componentOptions: managedItemOptions,
      currencyUnits: studio?.currencyUnits ?? [],
      currencyEnabled: studio?.currencyEnabled === true,
    }),
    rowTarget: (entry) => resultRowTarget(entry?.id),
    choices: gatheringSetShape(taskResolutionMode).choices,
    labels: {
      readonlyHint: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.CurrencyOffHint',
        'Currency is off for this system, so this task can’t be attempted. Switch Currency back on in System Overview, under Optional features, or remove this row.'
      ),
    },
  });
  const simpleAward = $derived.by(() => {
    if (gatheringCheck?.enabled !== true) return 'noCheck';
    return permitsFailureResults(gatheringCheck?.failureResultPolicy) ? 'failure' : 'noFailure';
  });
  const outcomeCount = $derived.by(() => {
    const key = routedCheck?.type === 'fixed' ? 'fixedOutcomes' : 'relativeOutcomes';
    return Array.isArray(routedCheck?.[key]) ? routedCheck[key].length : 0;
  });
  // A d100 task's Failure tab shows while the system can fail an attempt, counting what it holds.
  const failureRoutes = $derived(
    taskResolutionMode === 'd100' ? d100FailureRoutes(gatheringCheck, rewardRules) : null
  );
  const failureCount = $derived(failureRoutes ? failureTabCount(task) : null);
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
        currency: studio
          ? { enabled: studio.currencyEnabled === true, units: studio.currencyUnits ?? [] }
          : null,
        events: studio?.systemConfig?.events,
      },
      text
    )
  );

  // A Failure tab the system no longer draws falls back to Drops.
  const shownTab = $derived(activeTab === 'failure' && !failureRoutes ? 'results' : activeTab);
  // Each tab's own blocking notice: the Failure set's errors on Failure, the rest on Results.
  const tabBlockingNotice = $derived(
    shownTab === 'results'
      ? readiness.blockingNotice
      : shownTab === 'failure'
        ? readiness.failureBlockingNotice
        : ''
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
      activeTab={shownTab}
      mode={taskResolutionMode}
      resultCount={resultTabCount(task, taskResolutionMode, gatheringCheck)}
      {failureCount}
      badges={{ validation: readiness.marks }}
      onSelect={onTabChange}
    />
    <!-- The blocking notice's page position, outside the scroller so it stays in view. -->
    {#if tabBlockingNotice}
      <div class="manager-editor-notice-position" data-notice-position="page">
        <Notice
          blocking
          tone="danger"
          title={tabBlockingNotice}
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
      id={`gathering-task-panel-${shownTab}`}
      aria-labelledby={`gathering-task-tab-${shownTab}`}
      tabindex="-1"
      data-keyboard-focus="true"
      data-gathering-task-panel={shownTab}
      bind:this={tabPanel}
    >
      {#if shownTab === 'validation'}
        <GatheringTaskValidationTab {text} validation={readiness} onSelectIssue={selectIssue} />
      {:else if shownTab === 'results' || shownTab === 'failure'}
        <GatheringTaskResultsTab
          {text}
          section={shownTab}
          {failureRoutes}
          eventOptions={studio?.systemConfig?.events ?? []}
          onOpenCheck={studio?.openGatheringCheck ?? null}
          onOpenEvents={studio?.openEvents ?? null}
          {task}
          {taskResolutionMode}
          routedOutcomeTiers={routedTiers}
          {simpleAward}
          failureResults={permitsFailureResults(gatheringCheck?.failureResultPolicy)}
          {outcomeCount}
          onOpenMode={studio?.openModeSettings ?? null}
          warnings={readiness.warnings}
          heldBlock={readiness.heldBlock}
          selectedRowId={selectedDropId}
          modifierEditor={dropModifierEditor}
          {rewardRules}
          {gatheringCheck}
          {managedItemOptions}
          componentTagOptions={studio?.system?.componentTagOptions ?? []}
          {resultKinds}
          {onUpdateTask}
          {onAddDrop}
          {onSelectDrop}
          {onUpdateDrop}
          {onDeleteDrop}
          {onDuplicateDrop}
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
          biomeAggregation={rewardRules?.biomeModifierAggregation}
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
