/**
 * The `gatheringSystemMode` seeds for a Progressive task's award steps in the player app. Each
 * starts from the `progressive` seed with a check the gatherer can roll and gives Scrape Ridge Moss
 * three steps, Moonleaf, Bitterbark and Emberbloom, then forbids re-ordering them, gives the
 * components long names, or gives Forage for Herbs the same steps and reveals it in Shadow
 * Thicket, a blind place, which lists none.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const RIDGEMOSS = 'hb-task-ridgemoss';
const FORAGE = 'hb-task-forage';
const THICKET = 'hb-env-thicket';
const GATHERER = 'lab-actor-brenna';
const STEP_COMPONENTS = ['hb-moonleaf', 'hb-bitterbark', 'hb-emberbloom'];
const LONG_NAMES = Object.freeze({
  'hb-moonleaf': 'Moonleaf Gathered Under the Second Harvest Moon of the Greater Marsh',
  'hb-bitterbark': 'Bitterbark Stripped From the Northern Face of an Old Ridge Pine',
  'hb-emberbloom': 'Emberbloom',
});

/** Each flag value and what it adds to the `progressive` seed. */
export const PROGRESSIVE_STEP_SEEDS = Object.freeze({
  'progressive-steps': { base: 'progressive' },
  'progressive-steps-fixed': { base: 'progressive', fixed: true },
  'progressive-steps-long-names': { base: 'progressive', longNames: true },
  'progressive-steps-blind': { base: 'progressive', blind: true },
});

const stepSet = (taskId) => [
  {
    id: `lab-${taskId}-steps`,
    name: 'Award steps',
    results: STEP_COMPONENTS.map((componentId) => ({
      id: `lab-${taskId}-${componentId}`,
      componentId,
      quantity: 1,
    })),
  },
];

function seededTask(task, seed) {
  const target = seed.blind ? FORAGE : RIDGEMOSS;
  if (task.id !== target) return task;
  const stepped = { ...task, resultGroups: stepSet(task.id) };
  return seed.fixed ? { ...stepped, allowPlayerResultReorder: false } : stepped;
}

/**
 * Writes the steps seed over its `base` Progressive seed, which the caller has applied.
 *
 * @param {object} content The lab world content.
 * @param {object} seed An entry of {@link PROGRESSIVE_STEP_SEEDS}.
 */
export function seedProgressiveSteps(content, seed) {
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  system.gatheringCraftingCheck.progressive.rollFormula = '1d20 + 4';
  slice.tasks = slice.tasks.map((task) => seededTask(task, seed));
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map((task) =>
    seededTask(task, seed)
  );
  if (seed.longNames) {
    for (const component of content.components) {
      if (LONG_NAMES[component.id]) component.name = LONG_NAMES[component.id];
    }
  }
  if (seed.blind) {
    const key = `actor:Actor_${GATHERER}:${THICKET}:${FORAGE}`;
    const reveal = { environmentId: THICKET, taskId: FORAGE, scope: 'party' };
    content.actorFlags = {
      [GATHERER]: { fabricate: { gatheringState: { reveals: { [key]: reveal } } } },
    };
  }
}
