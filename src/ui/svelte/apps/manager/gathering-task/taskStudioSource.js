import { countComponentsByTag } from '../../../../model/vocabularyUsage.js';

/** `tools`, each with its component's `componentName` and `componentImg`. */
function toolsWithComponents(tools, options) {
  const components = new Map(options.map((item) => [String(item?.id), item]));
  return tools.map((tool) => {
    const component = components.get(String(tool?.componentId));
    return { ...tool, componentName: component?.name || '', componentImg: component?.img || '' };
  });
}

/** What a Consumed requirement in `system` may name. */
function consumedCatalogueOf(system, options) {
  const essences = system.features?.essences === true ? system.essenceDefinitions : null;
  return {
    componentOptions: options,
    essenceOptions: Array.isArray(essences) ? essences : [],
    itemTags: Array.isArray(system.itemTags) ? system.itemTags : [],
    tagComponentCounts: countComponentsByTag(system.componentTagOptions || []),
  };
}

/**
 * One attempt of `request.draft` rolled by the engine's own sandbox, which writes nothing to the
 * world: its answer, or `{ refusal: 'engine' }` with no engine to roll it.
 */
async function trySandbox(services, request) {
  const run = services()?.runGatheringSandbox;
  return typeof run === 'function' ? run(request) : { refusal: 'engine' };
}

/**
 * One getter object for every gathering task surface: the system's mode and stamina switch, what
 * the environment count reads, the system, its vocabulary, components, tools, rules, node economy,
 * Routed tiers and switched-off state, the editor's tab, and the task library's actions; Duplicate
 * and Delete answer what became of them. Each getter reads when it is read, so a holder stays
 * current.
 */
export function createTaskStudio({
  gathering,
  drafts,
  selectedSystemId,
  componentOptions = () => [],
  services = () => null,
}) {
  return {
    /** The system's mode, every task's; null until the world is upgraded. */
    get mode() {
      return gathering.gatheringTaskResolutionMode ?? null;
    },
    get staminaOn() {
      return gathering.selectedGatheringTaskStaminaEnabled === true;
    },
    get environments() {
      return gathering.environmentList;
    },
    get conditionSettings() {
      return gathering.selectedGatheringSystemConfig?.conditions ?? null;
    },
    get systemId() {
      return selectedSystemId();
    },
    /** The system's gathering slice: its vocabularies and conditions. */
    get systemConfig() {
      return gathering.selectedGatheringSystemConfig ?? {};
    },
    /** The system's components, each with its name, art and progressive difficulty. */
    get components() {
      return componentOptions();
    },
    /** Every outcome of the Routed check's active list, failing ones offered by policy. */
    get routedTiers() {
      return gathering.gatheringTaskRoutedOutcomeTiers ?? [];
    },
    /** The world's currency units, which a result set's currency row names. */
    get currencyUnits() {
      return gathering.gatheringCurrencyUnits ?? [];
    },
    /** Whether the system takes part in currency, so its result sets may award it. */
    get currencyEnabled() {
      return gathering.gatheringSystem?.requirements?.currency?.enabled === true;
    },
    /** The task open in the editor, or null. */
    get editing() {
      return gathering.editingGatheringTask ?? null;
    },
    /** The task editor's open tab. */
    get editorTab() {
      return gathering.gatheringTaskTab ?? 'overview';
    },
    /** The crafting system the tasks belong to, with its gathering check. */
    get system() {
      return gathering.gatheringSystem ?? null;
    },
    /** The system's reward rules, which d100 odds select drops by. */
    get rules() {
      return gathering.selectedGatheringRules ?? null;
    },
    /** The node economy: whether nodes are on, and a new pool's defaults. */
    get nodeEconomy() {
      return gathering.selectedGatheringTaskNodeEconomy ?? null;
    },
    /** The system's tools. */
    get tools() {
      const tools = gathering.gatheringSystem?.tools;
      return Array.isArray(tools) ? tools : [];
    },
    /** The system's tools, each with its component's `componentName` and `componentImg`. */
    get toolsLibrary() {
      return toolsWithComponents(this.tools, componentOptions());
    },
    /**
     * What a Consumed requirement may name: the system's components, its essences while the
     * essence feature is on, and its item tags with how many components carry each.
     */
    get consumedCatalogue() {
      return consumedCatalogueOf(gathering.gatheringSystem ?? {}, componentOptions());
    },
    /** The selected task's switch-on readiness while a stored system mode keeps it off. */
    get switchOff() {
      return gathering.gatheringTaskSwitchOff ?? null;
    },
    trySandbox: (request) => trySandbox(services, request),
    ...taskStudioActions(drafts),
  };
}

/** The task library's actions, and the routes a task's editor opens. */
function taskStudioActions(drafts) {
  return {
    select: drafts.selectGatheringTask,
    create: drafts.createGatheringTask,
    edit: drafts.editGatheringTask,
    duplicate: drafts.duplicateGatheringTask,
    remove: drafts.deleteGatheringTask,
    toggle: drafts.toggleGatheringTaskEnabled,
    /** Gathering settings' Readiness tab, where the system's mode is chosen. */
    openModeSettings: () => drafts.openGatheringSection('settings', 'readiness'),
    /** Checks › Gathering, where a d100 attempt's failure rule and triggers are set. */
    openGatheringCheck: () => drafts.openGatheringCheck(),
    /** Gathering › Events, where the system's events are made. */
    openEvents: () => drafts.openGatheringSection('events'),
  };
}
