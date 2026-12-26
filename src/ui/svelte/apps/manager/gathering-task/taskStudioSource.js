/**
 * One getter object for every gathering task surface: the system's mode and stamina switch, what
 * the environment count reads, the system's vocabulary, components, Routed tiers and switched-off
 * state, and the task library's actions; Duplicate and Delete answer what became of them. Each
 * getter reads when it is read, so a holder stays current.
 */
export function createTaskStudio({
  gathering,
  drafts,
  selectedSystemId,
  componentOptions = () => [],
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
    /** The Routed check's success tiers a result set is named after to award on. */
    get routedTiers() {
      return gathering.gatheringTaskRoutedOutcomeTiers ?? [];
    },
    /** The task open in the editor, or null. */
    get editing() {
      return gathering.editingGatheringTask ?? null;
    },
    /** The selected task's switch-on readiness while a stored system mode keeps it off. */
    get switchOff() {
      return gathering.gatheringTaskSwitchOff ?? null;
    },
    select: drafts.selectGatheringTask,
    create: drafts.createGatheringTask,
    edit: drafts.editGatheringTask,
    duplicate: drafts.duplicateGatheringTask,
    remove: drafts.deleteGatheringTask,
    toggle: drafts.toggleGatheringTaskEnabled,
    /** Gathering settings' Readiness tab, where the system's mode is chosen. */
    openModeSettings: () => drafts.openGatheringSection('settings', 'readiness'),
  };
}
