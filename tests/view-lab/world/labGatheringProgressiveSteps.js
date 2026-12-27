/**
 * The `gatheringSystemMode` seeds for a Progressive task's award steps in the player app. Each
 * starts from the `progressive` seed with a check the gatherer can roll and gives Scrape Ridge Moss
 * three steps, Moonleaf, Bitterbark and Emberbloom. Bitterbark authors a `visible` gathering
 * complication, which each step it stands on forecasts, and Moonleaf a `gmOnly` one, which none
 * does. A seed then forbids re-ordering them, gives the components long names, switches the
 * system's component complications off, takes Emberbloom's DC away, or gives Forage for Herbs the
 * same steps and reveals it in Shadow Thicket, a blind place, which lists none.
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
  'progressive-steps-complications-off': { base: 'progressive', complicationsOff: true },
  'progressive-steps-no-dc': { base: 'progressive', noDc: true },
});

const complication = (id, overrides) => ({
  id,
  severity: 'major',
  activities: { gathering: true },
  when: { stageMissed: true },
  ...overrides,
});
/** What each step component authors: a player-visible complication and a GM's secret one. */
const COMPLICATIONS = Object.freeze({
  'hb-bitterbark': [
    complication('lab-bitterbark-sap', {
      name: 'Sap burns',
      description: 'Raw sap blisters bare hands; the gatherer works the next hour gloved and slow.',
      visibility: 'visible',
    }),
  ],
  'hb-moonleaf': [
    complication('lab-moonleaf-secret', {
      name: 'Watched by the marsh',
      description: 'Something in the reeds notes who took the leaf.',
      visibility: 'gmOnly',
    }),
  ],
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
 * Applies `flag`'s steps seed over its `base` Progressive seed, which `seedBase` writes; false for a
 * flag that is no steps seed.
 *
 * @param {object} content The lab world content.
 * @param {string} flag The `gatheringSystemMode` flag value.
 * @param {(content: object, flag: string) => void} seedBase The system-mode seeder.
 * @returns {boolean}
 */
export function seedProgressiveSteps(content, flag, seedBase) {
  const seed = PROGRESSIVE_STEP_SEEDS[flag];
  if (!seed) return false;
  seedBase(content, seed.base);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  system.gatheringCraftingCheck.progressive.rollFormula = '1d20 + 4';
  slice.tasks = slice.tasks.map((task) => seededTask(task, seed));
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map((task) =>
    seededTask(task, seed)
  );
  for (const component of content.components) {
    if (COMPLICATIONS[component.id]) component.complications = COMPLICATIONS[component.id];
    if (seed.longNames && LONG_NAMES[component.id]) component.name = LONG_NAMES[component.id];
    if (seed.noDc && component.id === 'hb-emberbloom') component.difficulty = 0;
  }
  if (seed.complicationsOff) slice.rules = { ...slice.rules, progressiveComplications: false };
  if (seed.blind) {
    const key = `actor:Actor_${GATHERER}:${THICKET}:${FORAGE}`;
    const reveal = { environmentId: THICKET, taskId: FORAGE, scope: 'party' };
    content.actorFlags = {
      [GATHERER]: { fabricate: { gatheringState: { reveals: { [key]: reveal } } } },
    };
  }
  return true;
}
