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
  'routed-check-on': { mode: 'routed', check: true },
  'd100-check-off': { mode: 'd100', check: false },
  'd100-long': { mode: 'd100', check: true, name: LONG_NAME },
  // Cut Icecap Fronds also loses its drop rows, so it cannot be switched on under d100.
  'd100-waiting': { mode: 'd100', check: true, waiting: true },
  // The longest callout: a long task and system name, and the reason with the longest copy.
  'd100-waiting-long': {
    mode: 'd100',
    check: true,
    waiting: true,
    name: LONG_NAME,
    marker: { mode: 'straight', reason: 'limitedRewards' },
    taskName: 'Cut Icecap Fronds from the Frozen Shelf below the Glass-Cold Northern Falls',
  },
});

const successGroup = (id, componentId) => [
  { id: `${id}-success`, name: 'Success', results: [{ componentId, quantity: 1 }] },
];

/** Herbalism's tasks with the two authored for other modes, as new objects. */
function seededTasks(tasks, { waiting = false, marker = null, taskName = null } = {}) {
  return tasks.map((task) => {
    if (task.id === 'hb-task-ridgemoss') {
      return { ...task, resultGroups: successGroup(task.id, 'hb-bitterbark') };
    }
    if (task.id !== 'hb-task-icecap') return task;
    const modeSwitchOff = marker ?? { mode: 'routed', reason: 'otherMode' };
    const marked = { ...task, modeSwitchOff, resultGroups: successGroup(task.id, 'hb-frostcap') };
    if (taskName) marked.name = taskName;
    return waiting ? { ...marked, dropRows: [] } : marked;
  });
}

export function seedGatheringSystemMode(content, flag) {
  const seed = SEEDS[flag];
  if (!seed) return;
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.resolutionMode = seed.mode;
  slice.tasks = seededTasks(slice.tasks, seed);
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: seed.check,
    routed: { rollFormula: '1d20 + @skills.nat.total' },
  };
  if (seed.name) system.name = seed.name;
}
