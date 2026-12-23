/**
 * A Gathering Resolution Mode change: the check switch it writes and its confirmation's counts.
 * Tasks are graded by the engine's start validation, so the two cannot disagree.
 */
import { arrayOrEmpty } from '../../utils/scalars.js';
import { validateTaskConfiguration } from '../GatheringEngine.js';

/** The check switch a change writes: off for Simple, on for d100 or leaving Simple, else `null`. */
export function gatheringCheckWrite(fromMode, toMode) {
  if (toMode === 'simple') return false;
  if (toMode === 'd100' || fromMode === 'simple') return true;
  return null;
}

/** Whether `task` holds results that `mode` reads: d100 its drop rows, every other mode its groups. */
function holdsResultsFor(task, mode) {
  const results = mode === 'd100' ? task?.dropRows : task?.resultGroups;
  return arrayOrEmpty(results).length > 0;
}

/** Live tasks are graded under `toMode`; a switched-off one is named only when it would validate. */
export function gatheringModeChangeInput({ tasks, fromMode, toMode, system, runCount = 0 }) {
  const list = arrayOrEmpty(tasks);
  const fits = new Map(
    list.map((task) => [
      task,
      validateTaskConfiguration({ ...task, resolutionMode: toMode }, system).length === 0,
    ])
  );
  const names = (keep) => list.filter(keep).map((task) => String(task?.name ?? ''));
  const live = (task) => task?.enabled !== false && !task?.modeSwitchOff;
  return {
    taskCount: list.length,
    unusedCount: list.filter((task) => holdsResultsFor(task, fromMode)).length,
    needsResults: names((task) => live(task) && !fits.get(task)),
    ready: names((task) => live(task) && fits.get(task)),
    switchedOff: names((task) => Boolean(task?.modeSwitchOff) && fits.get(task)),
    checkEnabled: system?.gatheringCraftingCheck?.enabled !== false,
    runCount,
  };
}
