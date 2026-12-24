/**
 * The admin store's switch-on of a task a mode conversion switched off, and its readiness. A task
 * comes back only for a system whose gathering slice stores a valid mode, and only once the
 * confirmation's grader finds it valid under that mode.
 */
import { queueGatheringConfigWrite } from '../../../systems/gatheringConfigWriteQueue.js';
import { savableGatheringMode } from '../../../systems/gatheringModeChoice.js';
import { switchOffMarkerOf } from '../../../systems/gatheringSwitchOffMarker.js';
import { switchOffReadiness, switchedOn } from '../../../systems/manager/gatheringSwitchOff.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { gatheringWorldSeam } from './gatheringWorldSeam.js';

const SETTING = 'gatheringConfig';
// Each refusal's notice, by reason: a failed write is an error, any other refusal a warning.
const NOTICES = Object.freeze({
  writeFailed: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Refused.writeFailed',
  notGM: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Refused.notGM',
  noTask: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Refused.noTask',
  notSwitchedOff: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Refused.notSwitchedOff',
  noStoredMode: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Refused.noStoredMode',
  doesNotValidate: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Refused.doesNotValidate',
});

const refusedTurn = (reason) =>
  Object.assign(new Error(`Gathering switch-on: ${reason}`), { reason });
const sameId = (task, taskId) => String(task?.id ?? '') === String(taskId ?? '');

/**
 * The same seams as `createGatheringModeActions`; `gatheringConfig` normalizes the setting as it
 * stands when called, so a call inside a queue turn reads that turn's setting.
 */
export function createGatheringSwitchOnActions({ services, gatheringConfig, refresh }) {
  const readRaw = () => services.getSetting?.(SETTING) || {};
  const systems = () => services.getCraftingSystemManager?.() ?? null;
  const world = gatheringWorldSeam(services);

  /** The switch-on readiness of `task` as the store last published its system's slice. */
  function gatheringTaskSwitchOff(systemId, task) {
    const slice = gatheringConfig()?.systems?.[systemId] ?? null;
    const system = systems()?.getSystem?.(systemId) ?? null;
    const readiness = switchOffReadiness({ task, slice, system, world });
    return readiness && { ...readiness, systemName: String(system?.name ?? '') };
  }

  /**
   * One queue turn: the task is read as the setting stands inside it, and graded in the store's
   * normalized reading of that setting, as the screens grade it; the raw task is what is written.
   */
  async function switchOnTurn(systemId, taskId) {
    const latest = readRaw();
    const slice = latest.systems?.[systemId];
    const tasks = arrayOrEmpty(slice?.tasks);
    const task = tasks.find((entry) => sameId(entry, taskId));
    if (!task) throw refusedTurn('noTask');
    if (!switchOffMarkerOf(task)) throw refusedTurn('notSwitchedOff');
    if (!savableGatheringMode(slice, world)) throw refusedTurn('noStoredMode');
    const system = systems()?.getSystem?.(systemId) ?? null;
    const read = arrayOrEmpty(gatheringConfig()?.systems?.[systemId]?.tasks);
    const graded = read.find((entry) => sameId(entry, taskId));
    if (!graded || !switchOffReadiness({ task: graded, slice, system, world })?.ready) {
      throw refusedTurn('doesNotValidate');
    }
    const nextTasks = tasks.map((entry) => (entry === task ? switchedOn(task) : entry));
    const nextSlice = { ...slice, tasks: nextTasks };
    await services.setSetting(SETTING, {
      ...latest,
      systems: { ...latest.systems, [systemId]: nextSlice },
    });
  }

  function refuse(reason) {
    const key = NOTICES[reason] ?? NOTICES.writeFailed;
    services.notify?.[reason === 'writeFailed' ? 'error' : 'warn']?.(
      services.localize?.(key) ?? key
    );
    return Object.freeze({ refused: reason });
  }

  /** Clears `taskId`'s marker and enables it in one queue turn: `true`, or `{ refused }`, notified. */
  async function switchOnGatheringTask({ systemId, taskId } = {}) {
    if (services.isGM?.() !== true) return refuse('notGM');
    try {
      await queueGatheringConfigWrite(() => switchOnTurn(systemId, taskId));
      return true;
    } catch (error) {
      return refuse(error?.reason ?? 'writeFailed');
    } finally {
      await refresh();
    }
  }

  return { gatheringTaskSwitchOff, switchOnGatheringTask };
}
