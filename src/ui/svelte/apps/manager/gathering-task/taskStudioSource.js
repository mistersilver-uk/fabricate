/**
 * One getter object for every gathering task surface: the system's mode and switches, the
 * editor's open tab, what the environment count reads, and the task library's actions. Each
 * getter reads the route model when it is read, so a surface holding it stays current.
 */
export function createTaskStudio({ gathering, drafts, selectedSystemId }) {
  return {
    /** The system's mode, every task's; null until the world is upgraded. */
    get mode() {
      return gathering.gatheringTaskResolutionMode ?? null;
    },
    get staminaOn() {
      return gathering.selectedGatheringTaskStaminaEnabled === true;
    },
    get nodesOn() {
      return gathering.selectedGatheringTaskNodeEconomy?.enabled === true;
    },
    get editorTab() {
      return gathering.gatheringTaskTab;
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
    select: drafts.selectGatheringTask,
    create: drafts.createGatheringTask,
    edit: drafts.editGatheringTask,
    duplicate: drafts.duplicateGatheringTask,
    remove: drafts.deleteGatheringTask,
    toggle: drafts.toggleGatheringTaskEnabled,
    openModeSettings: () => drafts.openGatheringSection('settings'),
  };
}
