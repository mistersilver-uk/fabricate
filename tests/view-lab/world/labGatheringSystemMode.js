/**
 * The `gatheringSystemMode` lab flag: Herbalism's gathering slice stores a system mode, so
 * Gathering settings hosts the mode cards. Every seed gives the system a routed formula, Scrape
 * Ridge Moss a Success group, and switches Cut Icecap Fronds off with one, so a Routed change
 * names a ready task and a returning one beside those needing results.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const LONG_NAME =
  'Greenwarden Herbalism of the Seven Valleys, the Mistfen Marches and the Long Northern Reach';

/** Each flag value as the stored mode, the check switch, and the system name it sets. */
const SEEDS = Object.freeze({
  d100: { mode: 'd100', check: true },
  simple: { mode: 'simple', check: false },
  'routed-check-off': { mode: 'routed', check: false },
  'd100-long': { mode: 'd100', check: true, name: LONG_NAME },
});

const successGroup = (id, componentId) => [
  { id: `${id}-success`, name: 'Success', results: [{ componentId, quantity: 1 }] },
];

/** Herbalism's tasks with the two authored for other modes, as new objects. */
function seededTasks(tasks) {
  return tasks.map((task) => {
    if (task.id === 'hb-task-ridgemoss') {
      return { ...task, resultGroups: successGroup(task.id, 'hb-bitterbark') };
    }
    if (task.id !== 'hb-task-icecap') return task;
    const modeSwitchOff = { mode: 'routed', reason: 'otherMode' };
    return { ...task, modeSwitchOff, resultGroups: successGroup(task.id, 'hb-frostcap') };
  });
}

export function seedGatheringSystemMode(content, flag) {
  const seed = SEEDS[flag];
  if (!seed) return;
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.resolutionMode = seed.mode;
  slice.tasks = seededTasks(slice.tasks);
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: seed.check,
    routed: { rollFormula: '1d20 + @skills.nat.total' },
  };
  if (seed.name) system.name = seed.name;
}
