/**
 * How many drop rules, result sets or award steps a gathering task holds under its system's
 * mode: the one count its library row, its editor's header and Results tab, and its inspector show.
 */
import { permitsFailureResults } from '../../../../utils/failureResultPolicy.js';
import { iterableToArray } from '../../../../utils/scalars.js';

/** A task's result sets but its Failure set, which only a failed attempt awards. */
export const awardedSets = (task) =>
  iterableToArray(task?.resultGroups).filter((group) => group?.role !== 'failure');

const COUNTS = Object.freeze({
  d100: (task) => iterableToArray(task?.dropRows).length,
  simple: (task) => awardedSets(task).length,
  routed: (task) => awardedSets(task).length,
  progressive: (task) => iterableToArray(awardedSets(task)[0]?.results).length,
});

/** The mode a task is counted in: a world not yet upgraded keeps its drop rules. */
export const countedMode = (mode) => (Object.hasOwn(COUNTS, mode) ? mode : 'd100');

/** The count the Results tab draws for the mode: drop rules, result sets or award steps. */
export function taskModeCount(task, mode) {
  return COUNTS[countedMode(mode)](task);
}

/**
 * The Failure set a Simple task's system awards, or null: its check, the studio's, and results on
 * failure are on, and the set has a result. Every count and list of the task includes it.
 */
export function shownFailureSet(task, mode, studio) {
  const check = studio?.system?.gatheringCraftingCheck;
  const awarded = check?.enabled === true && permitsFailureResults(check?.failureResultPolicy);
  if (mode !== 'simple' || !awarded) return null;
  const holds = (group) => group?.role === 'failure' && iterableToArray(group.results).length > 0;
  return iterableToArray(task?.resultGroups).find(holds) ?? null;
}

/** The mode count every screen shows, on a row, a header or the inspector. */
export function taskShownCount(task, mode, studio) {
  return taskModeCount(task, mode) + (shownFailureSet(task, mode, studio) ? 1 : 0);
}
