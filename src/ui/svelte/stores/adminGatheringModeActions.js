/**
 * The admin store's Gathering Resolution Mode writes: the confirmation's preview and the save.
 * Both act only for a system whose gathering slice stores a valid mode; any other system is
 * refused and nothing is written to it.
 */
import { withGatheringSystemMode } from '../../../systems/gatheringResolutionMode.js';
import { isGatheringSystemMode } from '../../../systems/gatheringTaskModes.js';
import {
  gatheringCheckWrite,
  gatheringModeChangeInput,
} from '../../../systems/manager/gatheringModeChange.js';

const SETTING = 'gatheringConfig';
const SAVE_FAILED = 'FABRICATE.Admin.Manager.GatheringMode.Change.SaveFailed';

const refusal = (reason) => Object.freeze({ refused: reason });
const refusedWrite = (reason) =>
  Object.assign(new Error(`Gathering mode write: ${reason}`), { reason });

/** The mode `raw`'s slice for `systemId` stores, or null when it stores none or an invalid one. */
function storedMode(raw, systemId) {
  const mode = raw?.systems?.[systemId]?.resolutionMode;
  return isGatheringSystemMode(mode) ? mode : null;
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

  /** The confirmation's input for switching `systemId` to `mode`, or null when no change applies. */
  function previewGatheringModeChange({ systemId, mode } = {}) {
    const fromMode = storedMode(readRaw(), systemId);
    const system = systems()?.getSystem?.(systemId) ?? null;
    if (!fromMode || !system || !isGatheringSystemMode(mode) || mode === fromMode) return null;
    return gatheringModeChangeInput({
      tasks: gatheringConfig()?.systems?.[systemId]?.tasks,
      fromMode,
      toMode: mode,
      system,
      runCount: services.getActiveGatheringRunCount?.(systemId) ?? 0,
    });
  }

  async function writeCheck(systemId, enabled) {
    const check = systems().getSystem(systemId)?.gatheringCraftingCheck ?? {};
    if (check.enabled === enabled) return;
    await systems().updateSystem(systemId, { gatheringCraftingCheck: { ...check, enabled } });
  }

  /** Writes only the slice's mode, into the setting as it stands at the write. */
  async function writeMode(systemId, mode) {
    const latest = readRaw();
    if (!storedMode(latest, systemId)) throw refusedWrite('noStoredMode');
    const slice = latest.systems[systemId];
    if (slice.resolutionMode === mode) return;
    const nextSystems = { ...latest.systems, [systemId]: withGatheringSystemMode(slice, mode) };
    await services.setSetting(SETTING, { ...latest, systems: nextSystems });
  }

  /**
   * Switches `systemId` to `mode` and sets the gathering check by `gatheringCheckWrite`, answering
   * `true`, or `{ refused }` with nothing further written. Turning the check on goes before the
   * mode and turning it off after it, so no partial write leaves a mode that needs the check with
   * it off; the same call again converges.
   */
  async function setGatheringSystemMode({ systemId, mode } = {}) {
    if (services.isGM?.() !== true) return refusal('notGM');
    if (!isGatheringSystemMode(mode)) return refusal('unknownMode');
    const fromMode = storedMode(readRaw(), systemId);
    if (!fromMode) return refusal('noStoredMode');
    if (!systems()?.getSystem?.(systemId)) return refusal('noSystem');
    const check = gatheringCheckWrite(fromMode, mode);
    try {
      if (check === true) await writeCheck(systemId, true);
      await writeMode(systemId, mode);
      if (check === false) await writeCheck(systemId, false);
      return true;
    } catch (error) {
      services.notify?.error?.(services.localize?.(SAVE_FAILED) ?? SAVE_FAILED);
      return refusal(error?.reason ?? 'writeFailed');
    } finally {
      await refresh();
    }
  }

  return { previewGatheringModeChange, setGatheringSystemMode };
}
