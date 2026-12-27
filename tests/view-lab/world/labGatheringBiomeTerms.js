/**
 * The `gatheringSystemMode` seeds for a task's biome check terms (#3874). Each starts from a mode
 * seed of `labGatheringSystemMode.js`, gives Frostmark Ridge three biomes under the system's
 * strongest-of-each rule, and gives Tend the Slow Bloom those three and one id the vocabulary no
 * longer holds, each with a Roll and a DC shift: Mountain helps, Forest hinders, Coast varies.
 * The discovered seed lists Forest on Forage for Herbs with a Roll and reveals it in Shadow
 * Thicket, a blind place, where its other tasks stay opaque; the opaque seed reveals nothing.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const SLOWBLOOM = 'hb-task-slowbloom';
const FORAGE = 'hb-task-forage';
const RIDGE = 'hb-env-ridge';
const THICKET = 'hb-env-thicket';
const GATHERER = 'lab-actor-brenna';

/** Each flag value and the mode seed it starts from. */
export const BIOME_TERM_SEEDS = Object.freeze({
  'biome-terms-simple': { base: 'simple-check-on' },
  'biome-terms-simple-off': { base: 'simple' },
  'biome-terms-routed': { base: 'routed-tiers' },
  'biome-terms-routed-fixed': { base: 'routed-fixed' },
  'biome-terms-progressive': { base: 'progressive' },
  'biome-terms-d100': { base: 'd100' },
  'biome-terms-discovered': { base: 'simple-check-on', forage: true, discovered: true },
  // The same Roll on Forage for Herbs, never revealed, so Shadow Thicket lists it opaque.
  'biome-terms-opaque': { base: 'simple-check-on', forage: true },
});

const term = (biomeId, formula, dcShift) => ({ biomeId, formula, dcShift });
const SLOWBLOOM_TERMS = Object.freeze([
  term('mountain', '1d4 + @abilities.int.mod', -2),
  term('forest', '-2', 3),
  term('coast', '1d6 - 3', null),
  term('sunken-grove', '1d4', null),
]);

function seededTask(task, seed) {
  if (task.id === SLOWBLOOM) {
    return {
      ...task,
      biomes: SLOWBLOOM_TERMS.map((entry) => entry.biomeId),
      biomeCheckTerms: SLOWBLOOM_TERMS.map((entry) => ({ ...entry })),
    };
  }
  if (seed.forage && task.id === FORAGE) {
    return { ...task, biomes: ['forest'], biomeCheckTerms: [term('forest', '1d4', null)] };
  }
  return task;
}

/**
 * Applies `flag`'s biome-terms seed over its `base` mode seed, which `seedBase` writes; false for
 * a flag that is no biome-terms seed.
 *
 * @param {object} content The lab world content.
 * @param {string} flag The `gatheringSystemMode` flag value.
 * @param {(content: object, flag: string) => void} seedBase The system-mode seeder.
 * @returns {boolean}
 */
export function seedBiomeTerms(content, flag, seedBase) {
  const seed = BIOME_TERM_SEEDS[flag];
  if (!seed) return false;
  seedBase(content, seed.base);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.rules = { ...slice.rules, biomeModifierAggregation: 'strongestOfEach' };
  slice.tasks = slice.tasks.map((task) => seededTask(task, seed));
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map((task) =>
    seededTask(task, seed)
  );
  // A formula the gatherer can read, so a Routed or Progressive task can be attempted.
  const check = content.systems.find(
    (entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM
  ).gatheringCraftingCheck;
  for (const slot of ['routed', 'progressive']) {
    if (check[slot]) check[slot] = { ...check[slot], rollFormula: '1d20 + @skills.nat.mod' };
  }
  const ridge = content.environments.find((environment) => environment.id === RIDGE);
  ridge.biomes = ['mountain', 'forest', 'coast'];
  if (seed.discovered) {
    const key = `actor:Actor_${GATHERER}:${THICKET}:${FORAGE}`;
    const reveal = { environmentId: THICKET, taskId: FORAGE, scope: 'party' };
    content.actorFlags = {
      [GATHERER]: { fabricate: { gatheringState: { reveals: { [key]: reveal } } } },
    };
  }
  return true;
}
