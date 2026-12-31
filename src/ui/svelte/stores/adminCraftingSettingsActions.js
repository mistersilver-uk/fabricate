/**
 * The system-level mode writes of `createAdminStore`: the resolution mode (whose dry run and
 * route-exit prompt Crafting Settings reads, and which it writes on Save), the visibility mode,
 * the salvage resolution mode, the Gathering Resolution Mode and the gathering check's savers.
 */
import { get } from 'svelte/store';

import { summarizeModeChange } from '../../../systems/migrateRecipeForModeChange.js';
import { modeChangeRefusal } from '../../../systems/resolutionModeAvailability.js';

import { createGatheringCheckActions } from './adminGatheringCheckActions.js';
import { createGatheringModeActions } from './adminGatheringModeActions.js';

/** The resolution-mode change: its dry run, its write and its route-exit prompt. */
function createResolutionModeActions({ services, selectedSystemId, refresh, confirmDiscardDirty }) {
  /** The selected system and the requested change, or `null` without a system. */
  function pendingModeChange(resolutionMode) {
    const sysId = get(selectedSystemId);
    const system = sysId ? services.getCraftingSystemManager().getSystem(sysId) : null;
    if (!system) return null;
    const toMode = String(resolutionMode || '').trim() || 'simple';
    return { sysId, system, fromMode: system.resolutionMode || 'simple', toMode };
  }

  /**
   * The dry run of a change to `resolutionMode`: `{ fromMode, toMode, systemName, summary }`, or
   * `null` without a system, for the saved mode and for an unknown token.
   */
  function previewResolutionModeChange(resolutionMode) {
    const change = pendingModeChange(resolutionMode);
    if (!change || change.toMode === change.fromMode || modeChangeRefusal(change.toMode))
      return null;
    const { sysId, system, fromMode, toMode } = change;
    const recipes = services.getRecipeManager?.()?.getRecipes?.({ craftingSystemId: sysId }) || [];
    const summary = summarizeModeChange(recipes, fromMode, toMode, system);
    return { fromMode, toMode, systemName: system.name, summary };
  }

  /**
   * Writes a mode change with no dialog: Crafting Settings' Save is its confirmation. The saved
   * mode answers `true` and an unknown token `false`, both with no write; a refused or failed write
   * is notified and answers `false`. Every outcome of `updateSystem` refreshes, so a system write
   * that landed before a later throw shows.
   */
  async function setResolutionMode(resolutionMode) {
    const change = pendingModeChange(resolutionMode);
    if (!change) return false;
    if (change.toMode === change.fromMode) return true;
    if (modeChangeRefusal(change.toMode)) return false;

    try {
      await services
        .getCraftingSystemManager()
        .updateSystem(change.sysId, { resolutionMode: change.toMode });
      return true;
    } catch (error) {
      services.notify?.error?.(error?.message || 'Failed to change the resolution mode');
      return false;
    } finally {
      await refresh();
    }
  }

  /** The route-exit prompt for a staged mode switch: `'save' | 'discard' | 'cancel'`. */
  function confirmDiscardDirtyResolutionModeDraft(modeLabel) {
    return confirmDiscardDirty(
      'FABRICATE.Admin.Manager.Crafting.Settings.DiscardDirtyContent',
      'The switch to {mode} isn’t saved. Save it and continue, or discard it?',
      { mode: modeLabel }
    );
  }

  return {
    setResolutionMode,
    previewResolutionModeChange,
    confirmDiscardDirtyResolutionModeDraft,
  };
}

/** Whether any component has salvage a mode change could disable or trim. */
function hasSalvageSetUp({ components }) {
  return (components ?? []).some(
    ({ salvage }) => salvage?.enabled === true || salvage?.resultGroups?.length > 0
  );
}

function confirmSalvageModeChange(services, system, nextMode) {
  const localizeFn = services.localize;
  return services.confirmDialog({
    title:
      localizeFn?.('FABRICATE.Admin.SystemSettings.SalvageResolutionModeChangeTitle') ||
      'Change Salvage Resolution Mode?',
    content: `<p>${
      localizeFn?.('FABRICATE.Admin.SystemSettings.SalvageResolutionModeChangeContent', {
        name: system.name,
        mode: nextMode,
      }) ||
      `Changing the salvage resolution mode for ${system.name}: components incompatible with the new salvage mode will have salvage disabled.`
    }</p>`,
    yes: {
      label:
        localizeFn?.('FABRICATE.Admin.SystemSettings.SalvageResolutionModeChangeConfirm') ||
        'Change mode',
      callback: () => true,
    },
    no: { callback: () => false },
  });
}

export function createCraftingSettingsActions({
  services,
  selectedSystemId,
  refresh,
  confirmDiscardDirty,
  gatheringConfig,
}) {
  // Flat system-level visibility strategy. Non-destructive: unlike `setResolutionMode`,
  // switching `visibilityMode` migrates no recipes and needs no confirm — it only re-gates the
  // Crafting authoring surface.
  async function setVisibilityMode(mode) {
    const systemManager = services.getCraftingSystemManager();
    const sysId = get(selectedSystemId);
    if (!sysId) return;
    await systemManager.updateSystem(sysId, { visibilityMode: mode });
    await refresh();
  }

  // Salvage resolution mode is non-destructive: `updateSystem` runs only the inline salvage-cleanup
  // block, which reversibly disables salvage on incompatible components and deletes no recipes or
  // runs, so the confirm is salvage-accurate rather than the recipe-deletion warning. With no
  // component set up to salvage there is nothing to disable or trim, and nothing to confirm.
  async function setSalvageResolutionMode(salvageResolutionMode) {
    const systemManager = services.getCraftingSystemManager();
    const sysId = get(selectedSystemId);
    if (!sysId) return false;

    const system = systemManager.getSystem(sysId);
    if (!system) return false;

    const nextMode = String(salvageResolutionMode || '').trim() || 'progressive';
    const currentMode = system.salvageResolutionMode || 'simple';
    if (nextMode === currentMode) return true;

    const confirmed =
      !hasSalvageSetUp(system) || (await confirmSalvageModeChange(services, system, nextMode));
    if (!confirmed) return false;

    await systemManager.updateSystem(sysId, { salvageResolutionMode: nextMode });
    await refresh();
    return true;
  }

  return {
    ...createResolutionModeActions({ services, selectedSystemId, refresh, confirmDiscardDirty }),
    ...createGatheringModeActions({ services, gatheringConfig, refresh }),
    ...createGatheringCheckActions({ services, selectedSystemId, refresh }),
    setVisibilityMode,
    setSalvageResolutionMode,
  };
}
