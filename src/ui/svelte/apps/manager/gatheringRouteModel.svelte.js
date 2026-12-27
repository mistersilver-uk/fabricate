/**
 * The gathering workspace's read side: its tab, its task, event and drop selections and drafts,
 * the selected system's gathering library, and the presenters bound to that system. Every input
 * is a thunk read at call time. The model owns no effect: the root runs each reconciler
 * (`normalizeTab`, `resetTabOffRoute`, `reselectTask`, `reselectEvent`, `reselectDrop` and
 * `resetOnSystemSwitch`) from its own `$effect`.
 */
import {
  resolveGatheringResolution,
  withResolvedTaskModes,
} from '../../../../systems/gatheringResolutionMode.js';
import { gatheringRoutedTiers } from '../../../../systems/gatheringRoutedGroups.js';

import { complicationsOn } from './gathering-settings/gatheringModeToggles.js';
import { createGatheringSettingsTab } from './gathering-settings/gatheringSettingsTab.svelte.js';
import { taskTabKeepsRail } from './gathering-task/gatheringTaskRails.js';
import {
  activeEnvironmentCount,
  environmentDirtyFor,
  environmentFacts,
  environmentImage,
  environmentInvalidFor,
  environmentName,
  environmentSceneImage,
  environmentSceneState,
  environmentSelectionModeLabel,
  environmentStatusLabel,
  gatheringConditionLabel,
  gatheringDropImage,
  gatheringDropName,
  gatheringEventReferencingEnvironments,
  gatheringModifierCardHint,
  gatheringModifierCardTitle,
  gatheringModifierKindIcon,
  gatheringTaskDropRows,
  hasEnvironmentImage,
} from './gatheringDisplay.js';

const gatheringNavItems = [
  {
    id: 'environments',
    icon: 'fas fa-seedling',
    labelKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.Environments',
    labelFallback: 'Environments',
  },
  {
    id: 'tasks',
    icon: 'fas fa-list-check',
    labelKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.Tasks',
    labelFallback: 'Tasks',
    titleKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.TasksTitle',
    titleFallback: 'Gathering Tasks',
    hintKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.TasksHint',
    hintFallback: 'Browse gathering tasks before attaching them to environments.',
  },
  {
    id: 'encounters',
    icon: 'fas fa-masks-theater',
    labelKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.Encounters',
    labelFallback: 'Events',
    titleKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.EncountersTitle',
    titleFallback: 'Gathering events',
    hintKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.EncountersHint',
    hintFallback: 'Browse reusable events before attaching them to environments.',
  },
  {
    id: 'settings',
    icon: 'fas fa-sliders',
    labelKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.Settings',
    labelFallback: 'Settings',
    titleKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.SettingsPlaceholderTitle',
    titleFallback: 'Gathering settings',
    hintKey: 'FABRICATE.Admin.Manager.Environment.GatheringTabs.SettingsPlaceholderHint',
    hintFallback: 'Set system-level rules for gathering.',
  },
];

const SETTINGS_MODE_HINT = 'FABRICATE.Admin.Manager.Environment.GatheringTabs.SettingsModeHint';

/** The shell's names for one library record's selection, draft and editor state. */
export const TASK_FIELDS = Object.freeze({
  selectedId: 'selectedGatheringTaskId',
  draft: 'gatheringTaskDraft',
  baseline: 'gatheringTaskDraftBaseline',
  saving: 'gatheringTaskSaving',
  saveError: 'gatheringTaskSaveError',
  selected: 'selectedGatheringTask',
  editing: 'editingGatheringTask',
  dirty: 'gatheringTaskDraftDirty',
  validation: 'gatheringTaskValidation',
});

export const EVENT_FIELDS = Object.freeze({
  selectedId: 'selectedGatheringEventId',
  draft: 'gatheringEventDraft',
  baseline: 'gatheringEventDraftBaseline',
  saving: 'gatheringEventSaving',
  saveError: 'gatheringEventSaveError',
  selected: 'selectedGatheringEvent',
  editing: 'editingGatheringEvent',
  dirty: 'gatheringEventDraftDirty',
  validation: 'gatheringEventValidation',
});

function validateGatheringEventDraft(draft, text) {
  if (!draft) return { valid: true, errors: [] };
  const errors = [];
  if (!String(draft?.name || '').trim()) {
    errors.push(
      text('FABRICATE.Admin.Manager.Environment.Events.NameRequired', 'Name is required.')
    );
  }
  const rate = Number(draft?.dropRate);
  if (!Number.isFinite(rate) || rate < 1 || rate > 100) {
    errors.push(
      text(
        'FABRICATE.Admin.Manager.Environment.Events.DropRateInvalid',
        'Drop rate must be between 1 and 100.'
      )
    );
  }
  return { valid: errors.length === 0, errors };
}

/** Copy each part's accessors onto one object; a spread would read every getter once instead. */
export function mergeAccessors(...parts) {
  const model = {};
  for (const part of parts) {
    Object.defineProperties(model, Object.getOwnPropertyDescriptors(part));
  }
  return model;
}

/** Re-expose one record's accessors under the shell's names for them. */
function exposeFields(record, fields) {
  const exposed = {};
  for (const [field, name] of Object.entries(fields)) {
    const { get, set } = Object.getOwnPropertyDescriptor(record, field);
    Object.defineProperty(exposed, name, { get, set, enumerable: true });
  }
  return exposed;
}

/** An economy limitation's own `enabled` flag, or else the legacy single mode naming it. */
function economyLimitEnabled(economy, limit) {
  const block = economy[limit];
  return block != null && Object.prototype.hasOwnProperty.call(block, 'enabled')
    ? block.enabled === true
    : economy.mode === limit;
}

/** The selected system's gathering config, and the library and counts read off it. */
function createLibrary({ viewState, selectedSystemId }) {
  const environmentList = $derived(viewState().environments || []);
  const selectedGatheringRules = $derived(
    viewState().gatheringConfig?.systems?.[selectedSystemId()]?.rules || {
      rewardSelectionMode: 'highestRankedDrop',
      rewardLimit: 1,
      eventSelectionMode: 'allDrops',
      eventLimit: 1,
      eventPolicy: 'successWithEvent',
      toolBreakagePolicy: 'failureOnBreak',
      biomeModifierAggregation: 'strongestOfEach',
      eventVisibility: 'encounterChance',
    }
  );
  const selectedGatheringSystemConfig = $derived(
    viewState().gatheringConfig?.systems?.[selectedSystemId()] || {}
  );
  // Two independent limitation flags.
  const selectedGatheringEconomy = $derived(selectedGatheringSystemConfig.economy || {});
  const selectedGatheringTaskStaminaEnabled = $derived(
    economyLimitEnabled(selectedGatheringEconomy, 'stamina')
  );
  // The resource nodes switch and the stored node pool defaults a new pool is copied from.
  const selectedGatheringTaskNodeEconomy = $derived({
    enabled: economyLimitEnabled(selectedGatheringEconomy, 'nodes'),
    defaults: selectedGatheringEconomy.nodes?.defaults ?? null,
  });
  const gatheringTaskDefinitions = $derived(
    Array.isArray(selectedGatheringSystemConfig.tasks) ? selectedGatheringSystemConfig.tasks : []
  );
  const gatheringEventDefinitions = $derived(
    Array.isArray(selectedGatheringSystemConfig.events) ? selectedGatheringSystemConfig.events : []
  );
  // The task editor's default-environment options: the selected system's environments.
  const selectedSystemEnvironmentOptions = $derived(
    environmentList
      .filter(
        (environment) =>
          String(environment?.craftingSystemId || '') === String(selectedSystemId() || '')
      )
      .map((environment) => ({
        id: String(environment.id),
        name: String(environment.name || environment.id),
      }))
  );
  const gatheringNavCounts = $derived({
    environments: environmentList.length,
    tasks: gatheringTaskDefinitions.length,
    encounters: gatheringEventDefinitions.length,
    total:
      environmentList.length + gatheringTaskDefinitions.length + gatheringEventDefinitions.length,
  });

  return {
    get environmentList() {
      return environmentList;
    },
    get selectedGatheringRules() {
      return selectedGatheringRules;
    },
    get selectedGatheringSystemConfig() {
      return selectedGatheringSystemConfig;
    },
    get selectedGatheringTaskStaminaEnabled() {
      return selectedGatheringTaskStaminaEnabled;
    },
    get selectedGatheringTaskNodeEconomy() {
      return selectedGatheringTaskNodeEconomy;
    },
    get gatheringTaskDefinitions() {
      return gatheringTaskDefinitions;
    },
    get gatheringEventDefinitions() {
      return gatheringEventDefinitions;
    },
    get selectedSystemEnvironmentOptions() {
      return selectedSystemEnvironmentOptions;
    },
    get gatheringNavCounts() {
      return gatheringNavCounts;
    },
  };
}

/** The rail's gathering tab, the inspector tab it opens, and the page copy it names. */
function createTabs({ view, canShowEnvironments, isGatheringRoute, text }) {
  let activeGatheringTab = $state('environments');
  const displayedGatheringTab = $derived(activeGatheringTab);
  const visibleGatheringNavItems = gatheringNavItems;
  const gatheringInspectorTabs = $derived(
    visibleGatheringNavItems.filter((tab) => tab.id !== 'environments')
  );
  const isActiveGatheringChildRoute = $derived(
    isGatheringRoute() && visibleGatheringNavItems.some((tab) => tab.id === displayedGatheringTab)
  );
  const activeGatheringInspectorTab = $derived(
    gatheringInspectorTabs.find((tab) => tab.id === displayedGatheringTab) || null
  );
  const gatheringTabLabel = $derived.by(() => {
    const item = gatheringNavItems.find((entry) => entry.id === activeGatheringTab);
    return item ? text(item.labelKey, item.labelFallback) : '';
  });
  const activeGatheringNavItem = $derived(
    gatheringNavItems.find((entry) => entry.id === displayedGatheringTab) || null
  );
  const gatheringTabPageTitle = $derived(
    activeGatheringNavItem?.titleKey
      ? text(activeGatheringNavItem.titleKey, activeGatheringNavItem.titleFallback)
      : ''
  );
  const gatheringTabPageHint = $derived(
    activeGatheringNavItem?.hintKey
      ? text(activeGatheringNavItem.hintKey, activeGatheringNavItem.hintFallback)
      : ''
  );

  return {
    get activeGatheringTab() {
      return activeGatheringTab;
    },
    set activeGatheringTab(tab) {
      activeGatheringTab = tab;
    },
    get displayedGatheringTab() {
      return displayedGatheringTab;
    },
    get visibleGatheringNavItems() {
      return visibleGatheringNavItems;
    },
    get isActiveGatheringChildRoute() {
      return isActiveGatheringChildRoute;
    },
    get activeGatheringInspectorTab() {
      return activeGatheringInspectorTab;
    },
    get gatheringTabLabel() {
      return gatheringTabLabel;
    },
    get gatheringTabPageTitle() {
      return gatheringTabPageTitle;
    },
    get gatheringTabPageHint() {
      return gatheringTabPageHint;
    },
    // A restored token can still name a section that no longer exists, including the retired
    // `travel` one, which is now the World > Travel route.
    normalizeTab() {
      if (visibleGatheringNavItems.every((tab) => tab.id !== activeGatheringTab)) {
        activeGatheringTab = 'environments';
      }
    },
    resetTabOffRoute() {
      if (activeGatheringTab === 'environments') return;
      const currentView = view();
      if (currentView === 'environments' && canShowEnvironments()) return;
      if (currentView === 'gathering-task-edit' && canShowEnvironments()) return;
      if (currentView === 'gathering-event-edit' && canShowEnvironments()) return;
      activeGatheringTab = 'environments';
    },
  };
}

/**
 * One library record kind's selection and staged draft. The selection falls back to the first
 * record, and the header toolbar renders `saveError` beside Save.
 */
function createRecordDrafts({ definitions, validate }) {
  let selectedId = $state('');
  let draft = $state(null);
  let baseline = $state(null);
  let saving = $state(false);
  let saveError = $state('');
  const selected = $derived(
    definitions().find((entry) => entry.id === selectedId) || definitions()[0] || null
  );
  const editing = $derived(draft || selected);
  const dirty = $derived(
    !!(draft && baseline && JSON.stringify(draft) !== JSON.stringify(baseline))
  );
  const validation = $derived(validate(draft));

  return {
    get selectedId() {
      return selectedId;
    },
    set selectedId(id) {
      selectedId = id;
    },
    get draft() {
      return draft;
    },
    set draft(next) {
      draft = next;
    },
    get baseline() {
      return baseline;
    },
    set baseline(next) {
      baseline = next;
    },
    get saving() {
      return saving;
    },
    set saving(next) {
      saving = next;
    },
    get saveError() {
      return saveError;
    },
    set saveError(next) {
      saveError = next;
    },
    get selected() {
      return selected;
    },
    get editing() {
      return editing;
    },
    get dirty() {
      return dirty;
    },
    get validation() {
      return validation;
    },
    /** Keep a live selection; `false` means the workspace is hidden and the selection cleared. */
    reselect(shown) {
      if (!shown) {
        selectedId = '';
        return false;
      }
      if (selectedId && definitions().some((entry) => entry.id === selectedId)) return true;
      selectedId = definitions()[0]?.id || '';
      return true;
    },
    reset() {
      selectedId = '';
      draft = null;
      baseline = null;
      saving = false;
      saveError = '';
    },
  };
}

/** The drop row the task editor's inspector edits, falling back to the task's first row. */
function createDropSelection(editingTask) {
  let selectedGatheringDropId = $state('');
  const selectedGatheringDrop = $derived(
    gatheringTaskDropRows(editingTask()).find((row) => row.id === selectedGatheringDropId) ||
      gatheringTaskDropRows(editingTask())[0] ||
      null
  );

  return {
    get selectedGatheringDropId() {
      return selectedGatheringDropId;
    },
    set selectedGatheringDropId(id) {
      selectedGatheringDropId = id;
    },
    get selectedGatheringDrop() {
      return selectedGatheringDrop;
    },
    reselectDrop() {
      const task = editingTask();
      if (!task) {
        selectedGatheringDropId = '';
        return;
      }
      const rows = gatheringTaskDropRows(task);
      if (selectedGatheringDropId && rows.some((row) => row.id === selectedGatheringDropId)) return;
      selectedGatheringDropId = rows[0]?.id || '';
    },
  };
}

/** The task editor's tab, back on Overview whenever the route or the edited task changes. */
function createTaskTab(view, editingTask) {
  let gatheringTaskTab = $state('overview');
  let shownFor = '';

  return {
    get gatheringTaskTab() {
      return gatheringTaskTab;
    },
    set gatheringTaskTab(tab) {
      gatheringTaskTab = tab;
    },
    resetTaskTab() {
      const key = `${view()}\u{0}${editingTask()?.id ?? ''}`;
      if (key === shownFor) return;
      shownFor = key;
      gatheringTaskTab = 'overview';
    },
  };
}

/** The environment the browser and editor show, and the party realm-override gate. */
function createEnvironments(
  { viewState, view, selectedSystem, canShowEnvironments, text },
  library
) {
  const environmentValidationCount = $derived(
    Array.isArray(viewState().environmentValidationState?.errors)
      ? viewState().environmentValidationState.errors.length
      : 0
  );
  const selectedEnvironmentId = $derived(
    viewState().selectedEnvironmentId || viewState().environmentDraft?.id || ''
  );
  const environmentDraftForDisplay = $derived(viewState().environmentDraft || null);
  const shouldUseEnvironmentDraftForDisplay = $derived.by(() => {
    const currentView = view();
    return (
      Boolean(environmentDraftForDisplay) &&
      (currentView === 'environment-edit' ||
        viewState().environmentDraftDirty === true ||
        viewState().environmentDraftIsNew === true ||
        environmentDraftForDisplay.id === selectedEnvironmentId)
    );
  });
  const selectedEnvironment = $derived(
    shouldUseEnvironmentDraftForDisplay
      ? environmentDraftForDisplay
      : library.environmentList.find((environment) => environment.id === selectedEnvironmentId) ||
          library.environmentList.find(
            (environment) => environment.id === environmentDraftForDisplay?.id
          ) ||
          library.environmentList[0] ||
          null
  );
  const selectedEnvironmentFacts = $derived(
    environmentFacts(selectedEnvironment, viewState().environmentTaskCounts, text)
  );
  const selectedEnvironmentSceneState = $derived(
    environmentSceneState(selectedEnvironment, selectedSystem()?.sceneOptions, text)
  );
  // The selected system's participation in Travel & Realms.
  const gatheringRealmsEnabled = $derived(viewState().gatheringRealmSettings?.enabled === true);
  // A party's current-realm override is per selected system, so that system needs both the
  // gathering feature and its Travel & Realms toggle.
  const partyRealmOverridesAvailable = $derived(
    canShowEnvironments() &&
      gatheringRealmsEnabled &&
      viewState().partyRealmOverridesAvailable === true
  );
  const partyRealmOverridesUnavailableHint = $derived.by(() => {
    if (!selectedSystem() || selectedSystem()?.features?.gathering !== true) {
      return text(
        'FABRICATE.Admin.Manager.World.PartyOverrideGatheringRequired',
        'Select a crafting system with Gathering enabled to set a current-realm override.'
      );
    }
    if (gatheringRealmsEnabled) return '';
    return text(
      'FABRICATE.Admin.Manager.World.PartyOverrideTravelRequired',
      'Enable Travel & Realms in this system\u{2019}s settings to set a current-realm override.'
    );
  });

  return {
    get environmentValidationCount() {
      return environmentValidationCount;
    },
    get selectedEnvironmentId() {
      return selectedEnvironmentId;
    },
    get environmentDraftForDisplay() {
      return environmentDraftForDisplay;
    },
    get shouldUseEnvironmentDraftForDisplay() {
      return shouldUseEnvironmentDraftForDisplay;
    },
    get selectedEnvironment() {
      return selectedEnvironment;
    },
    get selectedEnvironmentFacts() {
      return selectedEnvironmentFacts;
    },
    get selectedEnvironmentSceneState() {
      return selectedEnvironmentSceneState;
    },
    get gatheringRealmsEnabled() {
      return gatheringRealmsEnabled;
    },
    get partyRealmOverridesAvailable() {
      return partyRealmOverridesAvailable;
    },
    get partyRealmOverridesUnavailableHint() {
      return partyRealmOverridesUnavailableHint;
    },
  };
}

/** The `gatheringDisplay.js` presenters that read state, bound to the selected system. */
function createPresenters({ viewState, selectedSystem, selectedSystemId, text }, parts) {
  const { library, environments } = parts;
  const sceneOptions = () => selectedSystem()?.sceneOptions;
  const managedItemOptions = () => selectedSystem()?.managedItemOptions;
  const conditionLabel = (kind, id) =>
    gatheringConditionLabel(kind, id, library.selectedGatheringSystemConfig);
  const activeCount = (record, kind, unownedSystemId) =>
    activeEnvironmentCount(record, kind, {
      environments: library.environmentList,
      systemId: selectedSystemId(),
      unownedSystemId,
      conditionSettings: library.selectedGatheringSystemConfig.conditions,
    });

  return {
    environmentName: (environment) => environmentName(environment, text),
    environmentImage: (environment) => environmentImage(environment, sceneOptions()),
    hasEnvironmentImage: (environment) => hasEnvironmentImage(environment, sceneOptions()),
    environmentSceneImage: (environment) => environmentSceneImage(environment, sceneOptions()),
    environmentSelectionModeLabel: (environment) =>
      environmentSelectionModeLabel(environment, text),
    environmentStatusLabel: (environment) => environmentStatusLabel(environment, text),
    environmentDirtyFor: (environment) => environmentDirtyFor(environment, viewState()),
    environmentInvalidFor: (environment) =>
      environmentInvalidFor(environment, viewState(), environments.environmentValidationCount),
    gatheringDropName: (row) => gatheringDropName(row, managedItemOptions(), text),
    gatheringDropImage: (row) => gatheringDropImage(row, managedItemOptions()),
    gatheringConditionLabel: conditionLabel,
    gatheringModifierKindIcon: (kind, conditionId) =>
      gatheringModifierKindIcon(kind, conditionId, library.selectedGatheringSystemConfig),
    gatheringModifierCardTitle: (kind, scope) => gatheringModifierCardTitle(kind, scope, text),
    gatheringModifierCardHint: (kind, scope) => gatheringModifierCardHint(kind, scope, text),
    gatheringEventReferencingEnvironments: (event) =>
      gatheringEventReferencingEnvironments(event, library.environmentList, selectedSystemId()),
    // An event counts an environment with no system as no system's.
    activeGatheringEventEnvironmentCount: (event) => activeCount(event, 'event', ''),
  };
}

/**
 * The selected system's gathering mode, null until the world is upgraded, and its tasks read
 * under it. The mode never reads the crafting system, so an edit to the system rebuilds none.
 */
function createResolution({ store, selectedSystemId }, library, tasks) {
  const context = $derived({
    slice: library.selectedGatheringSystemConfig,
    world: store?.()?.gatheringWorld?.() ?? null,
  });
  const systemResolution = $derived(resolveGatheringResolution(context));
  // Selects the gathering check editor and every task editor tab: each task has its system's mode.
  const gatheringResolutionMode = $derived(systemResolution.mode);
  // Every task in its resolved mode, for the readers that grade tasks by mode.
  const resolvedGatheringTasks = $derived(
    withResolvedTaskModes(library.gatheringTaskDefinitions, context)
  );
  // The saved task's readiness, since switching on writes the saved task and not the draft.
  const gatheringTaskSwitchOff = $derived(
    store?.()?.gatheringTaskSwitchOff?.(selectedSystemId?.(), tasks.selected) ?? null
  );
  return {
    get gatheringResolutionMode() {
      return gatheringResolutionMode;
    },
    get gatheringTaskSwitchOff() {
      return gatheringTaskSwitchOff;
    },
    /** Whether the system stores its own mode, which no task may override. */
    get gatheringModeFromSystem() {
      return systemResolution.source === 'system';
    },
    get gatheringTaskResolutionMode() {
      return gatheringResolutionMode;
    },
    get resolvedGatheringTasks() {
      return resolvedGatheringTasks;
    },
  };
}

/** A system's stamina pools, read only while stamina is on; a refused read is none. */
function staminaPools(world, systemId, enabled) {
  if (!enabled) return [];
  try {
    return world?.staminaPools?.(systemId) ?? [];
  } catch {
    return [];
  }
}

/**
 * What the system snapshot rail reads, which `GatheringSystemSnapshot` draws with the live world
 * clock and stamina pools, read through `readClock()` and `readStaminaPools()` whenever the world
 * moves, plus the `rules` and gathering check `failurePolicy` the Rules tab edits, whether that
 * check is on (`checkOn`), and the open settings tab.
 */
function createSnapshotSource(
  { store, viewState, selectedSystem, selectedSystemId },
  library,
  resolution,
  tabs
) {
  const settings = createGatheringSettingsTab(selectedSystemId);
  const systemSnapshot = $derived.by(() => {
    const state = viewState();
    const world = store?.()?.gatheringWorld?.() ?? null;
    const systemId = selectedSystemId();
    const staminaOn = library.selectedGatheringTaskStaminaEnabled;
    return {
      validation: state.systemValidation ?? null,
      resolution: {
        mode: resolution.gatheringResolutionMode,
        source: resolution.gatheringModeFromSystem ? 'system' : 'none',
      },
      slice: library.selectedGatheringSystemConfig,
      environments: library.environmentList,
      environmentTaskCounts: state.environmentTaskCounts ?? {},
      readStaminaPools: () => staminaPools(world, systemId, staminaOn),
      realms: {
        enabled: state.gatheringRealmSettings?.enabled === true,
        parties: state.travelParties ?? [],
      },
      readClock: () => world?.worldClock?.() ?? null,
      rules: library.selectedGatheringRules,
      failurePolicy: selectedSystem?.()?.gatheringCraftingCheck?.failureResultPolicy,
      checkOn: selectedSystem?.()?.gatheringCraftingCheck?.enabled === true,
      // The Economy tab's Go to environments: this workspace's own Environments tab.
      openEnvironments: () => (tabs.activeGatheringTab = 'environments'),
      settings,
    };
  });
  return {
    get systemSnapshot() {
      return systemSnapshot;
    },
  };
}

export function createGatheringRouteModel(inputs = {}) {
  const { store, selectedSystem, selectedSystemId, canShowEnvironments, text } = inputs;
  const library = createLibrary(inputs);
  const tabs = createTabs(inputs);
  const tasks = createRecordDrafts({
    definitions: () => library.gatheringTaskDefinitions,
    validate: (draft) =>
      draft
        ? store().validateGatheringLibraryTask?.(draft) || { valid: true, errors: [] }
        : { valid: true, errors: [] },
  });
  const events = createRecordDrafts({
    definitions: () => library.gatheringEventDefinitions,
    validate: (draft) => validateGatheringEventDraft(draft, text),
  });
  const drops = createDropSelection(() => tasks.editing);
  const taskTab = createTaskTab(inputs.view, () => tasks.editing);
  const environments = createEnvironments(inputs, library);
  const resolution = createResolution(inputs, library, tasks);
  // Only d100 keeps the drop inspector: Simple, Routed and Progressive own all their result
  // authoring, and with no mode yet the Results tab is the not-upgraded callout alone.
  const gatheringTaskResultGroupMode = $derived(resolution.gatheringResolutionMode !== 'd100');
  const gatheringTaskRoutedOutcomeTiers = $derived.by(() =>
    gatheringRoutedTiers(selectedSystem()?.gatheringCraftingCheck)
  );
  let lastGatheringSystemId = $state('');

  return mergeAccessors(
    library,
    tabs,
    exposeFields(tasks, TASK_FIELDS),
    exposeFields(events, EVENT_FIELDS),
    drops,
    taskTab,
    environments,
    createPresenters(inputs, { library, environments }),
    resolution,
    createSnapshotSource(inputs, library, resolution, tabs),
    {
      get gatheringTaskResultGroupMode() {
        return gatheringTaskResultGroupMode;
      },
      get gatheringTaskRoutedOutcomeTiers() {
        return gatheringTaskRoutedOutcomeTiers;
      },
      // Whether the task editor's open tab keeps the inspector rail, which the mode decides.
      get gatheringTaskKeepsRail() {
        return taskTabKeepsRail(taskTab.gatheringTaskTab, resolution.gatheringResolutionMode);
      },
      // The crafting system the tasks belong to, with its gathering check and tools.
      get gatheringSystem() {
        return selectedSystem() ?? null;
      },
      // The world's currency units, one ladder for every system.
      get gatheringCurrencyUnits() {
        const units = inputs.viewState?.()?.worldCurrency?.units;
        return Array.isArray(units) ? units : [];
      },
      // Component Studio's gathering pill: `true` while Progressive fires complications, `'off'`
      // while the Rules tab's switch is off, and `false` in every other mode.
      get gatheringComplicationActivity() {
        if (resolution.gatheringResolutionMode !== 'progressive') return false;
        return complicationsOn(library.selectedGatheringRules) || 'off';
      },
      // A system that stores its mode chooses it on Settings, so its subtitle says so.
      get gatheringTabPageHint() {
        const choosesMode =
          tabs.displayedGatheringTab === 'settings' && resolution.gatheringModeFromSystem;
        return choosesMode ? text(SETTINGS_MODE_HINT, '') : tabs.gatheringTabPageHint;
      },
      reselectTask() {
        if (!tasks.reselect(canShowEnvironments())) drops.selectedGatheringDropId = '';
      },
      reselectEvent() {
        events.reselect(canShowEnvironments());
      },
      resetOnSystemSwitch() {
        const systemId = selectedSystemId();
        if (systemId === lastGatheringSystemId) return;
        tabs.activeGatheringTab = 'environments';
        tasks.reset();
        events.reset();
        inputs.navRail().setGroupExpanded('gathering', inputs.isGatheringRoute());
        lastGatheringSystemId = systemId;
      },
    }
  );
}
