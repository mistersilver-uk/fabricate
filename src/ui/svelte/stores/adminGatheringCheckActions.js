/**
 * The gathering check savers of `createAdminStore`. The check is system-level, not per task: each
 * saver shallow-merges its patch into the selected system's `gatheringCraftingCheck`, and the
 * manager normalizes the whole check on write.
 */
import { get } from 'svelte/store';

import { failureCostFields } from '../../../systems/gatheringFailureCosts.js';

import { pruneGatheringTierIds } from './adminGatheringTierPrune.js';

export function createGatheringCheckActions({ services, selectedSystemId, refresh }) {
  async function saveGatheringCheckPatch(patch, afterWrite = null) {
    const systemManager = services.getCraftingSystemManager();
    const sysId = get(selectedSystemId);
    if (!sysId) return;
    const system = systemManager.getSystem(sysId);
    if (!system) return;
    const existing = system.gatheringCraftingCheck || {};
    await systemManager.updateSystem(sysId, {
      gatheringCraftingCheck: { ...existing, ...patch },
    });
    await afterWrite?.(sysId);
    await refresh();
  }

  const saveGatheringCheckActive = (enabled) =>
    saveGatheringCheckPatch({ enabled: enabled === true });
  const saveGatheringCheckProgressive = (progressive) => saveGatheringCheckPatch({ progressive });
  // A tier deleted from the check leaves no set listing it, read against the check as stored
  // after the write, never as sent, so a tier storage kept is kept in the sets too.
  const saveGatheringCheckRouted = (routed) =>
    saveGatheringCheckPatch({ routed }, (systemId) => {
      const stored = services.getCraftingSystemManager().getSystem(systemId);
      const landed = stored?.gatheringCraftingCheck?.routed;
      return pruneGatheringTierIds({ services, systemId, routed: landed });
    });
  // d100's failure rule block, `{ failureRule, failureBelow }`.
  const saveGatheringCheckD100 = (d100) => saveGatheringCheckPatch({ d100 });
  const saveGatheringCheckSimple = (simple) => saveGatheringCheckPatch({ simple });
  // What a failed attempt spends: only the valid `failureStamina` and `failureDepletesNode`.
  const saveGatheringCheckFailureCosts = (costs) =>
    saveGatheringCheckPatch(failureCostFields(costs));

  return {
    saveGatheringCheckActive,
    saveGatheringCheckProgressive,
    saveGatheringCheckRouted,
    saveGatheringCheckD100,
    saveGatheringCheckSimple,
    saveGatheringCheckFailureCosts,
  };
}
