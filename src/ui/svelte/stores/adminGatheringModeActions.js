/**
 * The admin store's Gathering Resolution Mode writes: the confirmation's preview and the save.
 * Both act only for a system that `savableGatheringMode` lets choose a mode, the predicate the
 * cards read too; any other system is refused, says why, and nothing is written to it.
 */
import { queueGatheringConfigWrite } from '../../../systems/gatheringConfigWriteQueue.js';
import { savableGatheringMode } from '../../../systems/gatheringModeChoice.js';
import { withGatheringSystemMode } from '../../../systems/gatheringResolutionMode.js';
import { isGatheringSystemMode } from '../../../systems/gatheringTaskModes.js';
import {
  gatheringCheckWrite,
  gatheringModeChangeInput,
} from '../../../systems/manager/gatheringModeChange.js';

import { createGatheringSwitchOnActions } from './adminGatheringSwitchOnActions.js';
import { gatheringWorldSeam } from './gatheringWorldSeam.js';

const SETTING = 'gatheringConfig';
// Each refusal's notice, by reason: a failed write is an error, any other refusal a warning.
const NOTICES = Object.freeze({
  writeFailed: 'FABRICATE.Admin.Manager.GatheringMode.Change.SaveFailed',
  notGM: 'FABRICATE.Admin.Manager.GatheringMode.Change.Refused.notGM',
  unknownMode: 'FABRICATE.Admin.Manager.GatheringMode.Change.Refused.unknownMode',
  noStoredMode: 'FABRICATE.Admin.Manager.GatheringMode.Change.Refused.noStoredMode',
  noSystem: 'FABRICATE.Admin.Manager.GatheringMode.Change.Refused.noSystem',
});

const NEW_SYSTEM_FAILED = 'FABRICATE.Admin.Manager.GatheringMode.NewSystemModeFailed';

/** The payload a system made in the manager is created with: `fields`, and a gathering check whose
 * d100 attempt fails on a natural 1 and whose failed attempt spends its full stamina but no node.
 * Importers and API callers send their own, which read `none`, full stamina and a node spent. */
export function newSystemPayload(fields) {
  const gatheringCraftingCheck = {
    d100: { failureRule: 'natural1' },
    failureStamina: 'full',
    failureDepletesNode: false,
  };
  return { ...fields, gatheringCraftingCheck };
}

const refusedWrite = (reason) =>
  Object.assign(new Error(`Gathering mode write: ${reason}`), { reason });

/** Tells the GM a new system's mode was not saved; answers false. */
function newSystemModeFailed(services) {
  services.notify?.error?.(services.localize?.(NEW_SYSTEM_FAILED) ?? NEW_SYSTEM_FAILED);
  return false;
}

/**
 * @param {object} seams
 * @param {object} seams.services The store's services: settings, systems, runs, GM, notices.
 * @param {() => object} seams.gatheringConfig The store's normalized gathering config.
 * @param {() => Promise<void>} seams.refresh Republishes the store after a write.
 */
export function createGatheringModeActions({ services, gatheringConfig, refresh }) {
  const readRaw = () => services.getSetting?.(SETTING) || {};
  const systems = () => services.getCraftingSystemManager?.() ?? null;
  const savedCheck = (systemId) => systems()?.getSystem?.(systemId)?.gatheringCraftingCheck;
  // The store's `gatheringWorld` seam bag, which the cards resolve through.
  const world = gatheringWorldSeam(services);
  const savedMode = (systemId) => savableGatheringMode(readRaw().systems?.[systemId], world);

  /** The confirmation's input for switching `systemId` to `mode`, or null when no change applies. */
  function previewGatheringModeChange({ systemId, mode } = {}) {
    const fromMode = savedMode(systemId);
    const system = systems()?.getSystem?.(systemId) ?? null;
    if (!fromMode || !system || !isGatheringSystemMode(mode) || mode === fromMode) return null;
    return gatheringModeChangeInput({
      tasks: gatheringConfig()?.systems?.[systemId]?.tasks,
      fromMode,
      toMode: mode,
      system,
      runs: services.getGatheringRunCounts?.(systemId),
    });
  }

  async function writeCheck(systemId, enabled) {
    const check = savedCheck(systemId) ?? {};
    if (check.enabled === enabled) return;
    await systems().updateSystem(systemId, { gatheringCraftingCheck: { ...check, enabled } });
  }

  /** Writes only the slice's mode, into the setting as it stands at the write. */
  async function writeMode(systemId, mode) {
    const latest = readRaw();
    const slice = latest.systems?.[systemId] ?? {};
    if (slice.resolutionMode === mode) return;
    const nextSystems = { ...latest.systems, [systemId]: withGatheringSystemMode(slice, mode) };
    await services.setSetting(SETTING, { ...latest, systems: nextSystems });
  }

  /**
   * One queue turn: the saved mode is read inside it. The check goes on before the mode and off
   * after it, so no partial write leaves a mode that needs the check with it off; a failed
   * check-off puts the old mode back, so the same Save can be pressed again.
   */
  async function saveTurn(systemId, mode) {
    const fromMode = savedMode(systemId);
    if (!fromMode) throw refusedWrite('noStoredMode');
    const check = gatheringCheckWrite(fromMode, mode, savedCheck(systemId));
    if (check === true) await writeCheck(systemId, true);
    await writeMode(systemId, mode);
    if (check !== false) return;
    try {
      await writeCheck(systemId, false);
    } catch (error) {
      await writeMode(systemId, fromMode).catch(() => {});
      throw error;
    }
  }

  function refuse(reason) {
    const key = NOTICES[reason] ?? NOTICES.writeFailed;
    services.notify?.[reason === 'writeFailed' ? 'error' : 'warn']?.(
      services.localize?.(key) ?? key
    );
    return Object.freeze({ refused: reason });
  }

  /** Switches `systemId` to `mode` in one queue turn: `true`, or `{ refused }`, notified. */
  async function setGatheringSystemMode({ systemId, mode } = {}) {
    if (services.isGM?.() !== true) return refuse('notGM');
    if (!isGatheringSystemMode(mode)) return refuse('unknownMode');
    if (!savedMode(systemId)) return refuse('noStoredMode');
    if (!systems()?.getSystem?.(systemId)) return refuse('noSystem');
    try {
      await queueGatheringConfigWrite(() => saveTurn(systemId, mode));
      return true;
    } catch (error) {
      return refuse(error?.reason ?? 'writeFailed');
    } finally {
      await refresh();
    }
  }

  /** A new system's slice stores `d100`, the mode a system with none reads as, unless it stores
   * one; a failed write is reported, never thrown, so the made system stays selected. */
  function storeNewSystemGatheringMode(systemId) {
    const stored = () => isGatheringSystemMode(readRaw().systems?.[systemId]?.resolutionMode);
    const turn = () => (stored() ? undefined : writeMode(systemId, 'd100'));
    return queueGatheringConfigWrite(turn).then(
      () => true,
      () => newSystemModeFailed(services)
    );
  }

  return {
    previewGatheringModeChange,
    setGatheringSystemMode,
    storeNewSystemGatheringMode,
    ...createGatheringSwitchOnActions({ services, gatheringConfig, refresh }),
  };
}
