/**
 * The `gatheringSystemMode` seeds for a Simple task's detail in the player app. Each starts from a
 * Simple seed of `labGatheringSystemMode.js` and gives Tend the Slow Bloom a Success set whose
 * amount is a dice expression, then gives it a formula the gatherer cannot read, blocks it by a
 * tool, by stamina, by an empty node or by the weather, reveals Forage for Herbs in Shadow
 * Thicket, or sets the event tier a player reads that blind place at.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const SLOWBLOOM = 'hb-task-slowbloom';
const FORAGE = 'hb-task-forage';
const THICKET = 'hb-env-thicket';
const RIDGE = 'hb-env-ridge';
const GATHERER = 'lab-actor-brenna';

/** Each flag value as the Simple seed it starts from and what it adds. */
export const SIMPLE_DETAIL_SEEDS = Object.freeze({
  'simple-detail': { base: 'simple-check-on' },
  'simple-detail-failure-off': { base: 'simple-failure-off' },
  // A formula that reads a value the gatherer does not have, so it cannot reduce to a number.
  'simple-detail-unreadable': { base: 'simple-check-on', formula: '1d20 + @skills.missing.level' },
  'simple-detail-tool-blocked': { base: 'simple-check-on', block: 'tool' },
  'simple-detail-stamina-blocked': { base: 'simple-check-on', block: 'stamina' },
  'simple-detail-node-blocked': { base: 'simple-check-on', block: 'node' },
  'simple-detail-conditions-blocked': { base: 'simple-check-on', block: 'conditions' },
  'simple-detail-discovered': { base: 'simple-check-on', discovered: true },
  'simple-detail-danger-only': { base: 'simple-check-on', tier: 'dangerLevelOnly' },
  'simple-detail-encounter-chance': { base: 'simple-check-on', tier: 'encounterChance' },
  'simple-detail-full': { base: 'simple-check-on', tier: 'full' },
});

const successSet = (id, componentId) => ({
  id: `lab-gathering-${id}-success`,
  name: 'Success',
  results: [
    {
      id: `lab-gathering-${id}-yield`,
      componentId,
      quantity: 1,
      quantityFormula: '1d2',
    },
  ],
});

const failureSet = (id) => ({
  id: `lab-gathering-${id}-failure`,
  name: 'Failure',
  role: 'failure',
  results: [{ id: `lab-gathering-${id}-ash`, componentId: 'hb-bitterbark', quantity: 1 }],
});

/** What each block adds to Tend the Slow Bloom. */
const BLOCKS = Object.freeze({
  tool: () => ({ toolIds: ['hb-tool-alembic'] }),
  stamina: () => ({ staminaCost: 6 }),
  node: () => ({
    nodes: { enabled: true, max: 3, depletionTiming: 'onSuccess', respawn: { policy: 'manual' } },
  }),
  // Herbalism's current weather is clear, so a task that needs rain waits on it.
  conditions: () => ({ weather: ['rain'] }),
});

function slowbloom(task, seed) {
  const sets = [successSet('bloom', 'hb-emberbloom'), ...(task.resultGroups ?? [])];
  return { ...task, resultGroups: sets, ...(seed.block && BLOCKS[seed.block]()) };
}

function forage(task) {
  return { ...task, resultGroups: [successSet('forage', 'hb-moonleaf'), failureSet('forage')] };
}

function seededTask(task, seed) {
  if (task.id === SLOWBLOOM) return slowbloom(task, seed);
  return seed.discovered && task.id === FORAGE ? forage(task) : task;
}

/** The gatherer's gathering state: Forage for Herbs revealed in Shadow Thicket under the party's
 *  actor key, or four of ten stamina left. */
function seedGathererState(content, seed) {
  const key = `actor:Actor_${GATHERER}:${THICKET}:${FORAGE}`;
  const reveal = { environmentId: THICKET, taskId: FORAGE, scope: 'party' };
  const state = {
    ...(seed.discovered && { reveals: { [key]: reveal } }),
    ...(seed.block === 'stamina' && {
      stamina: { [LAB_SYSTEM_IDS.HERBALISM]: { current: 4, max: 10 } },
    }),
  };
  if (Object.keys(state).length === 0) return;
  content.actorFlags = { [GATHERER]: { fabricate: { gatheringState: state } } };
}

/**
 * Writes the detail seed over its `base` Simple seed, which the caller has applied.
 *
 * @param {object} content The lab world content.
 * @param {object} seed An entry of {@link SIMPLE_DETAIL_SEEDS}.
 */
export function seedSimpleDetail(content, seed) {
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.tasks = slice.tasks.map((task) => seededTask(task, seed));
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map((task) =>
    seededTask(task, seed)
  );
  if (seed.block === 'stamina') slice.economy = { ...slice.economy, stamina: { enabled: true } };
  if (seed.block === 'node') {
    slice.economy = { ...slice.economy, nodes: { enabled: true } };
    const ridge = content.environments.find((environment) => environment.id === RIDGE);
    ridge.nodeRuntime = { ...ridge.nodeRuntime, [SLOWBLOOM]: { current: 0 } };
  }
  if (seed.formula) {
    const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
    system.gatheringCraftingCheck.simple.rollFormula = seed.formula;
  }
  seedGathererState(content, seed);
  if (seed.tier) slice.rules = { ...slice.rules, eventVisibility: seed.tier };
}
