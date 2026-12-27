/**
 * The `gatheringSystemMode` seeds for a Routed or Progressive task's check and outcomes in the
 * player app. Each starts from a Routed or Progressive seed whose check the gatherer can roll.
 * A Routed seed rolls 1d20 + 4 and gives Scrape Ridge Moss one result set per outcome: the
 * failing Barren set yields Frostcap, which the failure policy awards or not, and each success its
 * own component. The fixed seed routes the two roll bands; the blind seed gives Forage for Herbs
 * the sets and reveals it in Shadow Thicket; the long seed adds a sixth outcome no set lists, a
 * long component name, a dice amount and a set of three results. The refused Progressive seed
 * rolls a summed check under its total, which the start gate refuses before any roll, so every
 * Progressive task is listed blocked. `journal-long-yield` only names Emberbloom long, for the
 * Journal's yield preview of a Routed run whose Abundant outcome yields it.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const RIDGEMOSS = 'hb-task-ridgemoss';
const FORAGE = 'hb-task-forage';
const THICKET = 'hb-env-thicket';
const GATHERER = 'lab-actor-brenna';
const LONG_MOONLEAF = 'Moonleaf Gathered Under the Second Harvest Moon of the Greater Marsh';
const LONG_EMBERBLOOM = 'Emberbloom Plucked at Dawn from the Smouldering Slopes of the Ashen Reach';

/** Each flag value, the seed it starts from, and what it adds. */
export const ROUTED_PLAYER_SEEDS = Object.freeze({
  'routed-player': { base: 'routed-failure-tiers' },
  'routed-player-failure-off': { base: 'routed-tiers', policy: 'never' },
  'routed-player-fixed': { base: 'routed-fixed', fixed: true, policy: 'perRecord' },
  'routed-player-blind': { base: 'routed-failure-tiers', blind: true },
  'routed-player-long': { base: 'routed-failure-tiers', long: true },
  'progressive-check-refused': { base: 'progressive-steps', sumUnder: true },
  'journal-long-yield': { rename: ['hb-emberbloom', LONG_EMBERBLOOM] },
});

const result = (id, componentId, quantity = 1, quantityFormula = null) => ({
  id,
  componentId,
  quantity,
  ...(quantityFormula && { quantityFormula }),
});
const routedSet = (taskId, key, name, outcomeIds, results) => ({
  id: `lab-${taskId}-${key}`,
  name,
  checkOutcomeIds: outcomeIds,
  results: results.map(([componentId, quantity, formula], index) =>
    result(`lab-${taskId}-${key}-${index + 1}`, componentId, quantity, formula)
  ),
});

/**
 * One set per relative outcome of the lab's five, named for it: the boot's `1.39.0` pass gives each
 * set the ids of the outcomes it is named after, so a lab set cannot list two outcomes.
 */
function tierSets(taskId, long) {
  const sets = [
    routedSet(taskId, 'barren', 'Barren', ['hb-tier-barren'], [['hb-frostcap', 1]]),
    routedSet(taskId, 'meagre', 'Meagre', ['hb-tier-meagre'], [['hb-bitterbark', 1]]),
    routedSet(taskId, 'steady', 'Steady', ['hb-tier-steady'], [['hb-moonleaf', 2]]),
  ];
  if (long) {
    const rich = [
      ['hb-moonleaf', 1, '1d4 + @abilities.str.mod'],
      ['hb-emberbloom', 1],
      ['hb-bitterbark', 2],
    ];
    return [
      ...sets,
      routedSet(taskId, 'rich', 'Rich', ['hb-tier-rich'], rich),
      routedSet(taskId, 'bountiful', 'Bountiful', ['hb-tier-bountiful'], [['hb-emberbloom', 3]]),
    ];
  }
  return [
    ...sets,
    routedSet(taskId, 'rich', 'Rich', ['hb-tier-rich'], [['hb-moonleaf', 1, '1d4 + 1']]),
    routedSet(taskId, 'bountiful', 'Bountiful', ['hb-tier-bountiful'], [['hb-emberbloom', 2]]),
  ];
}

/** One set per fixed band. */
const bandSets = (taskId) => [
  routedSet(taskId, 'missed', 'Missed', ['hb-band-miss'], [['hb-bitterbark', 1]]),
  routedSet(taskId, 'found', 'Found', ['hb-band-found'], [['hb-moonleaf', 2]]),
];

function seededTask(task, seed) {
  if (seed.sumUnder) return task;
  if (task.id !== (seed.blind ? FORAGE : RIDGEMOSS)) return task;
  return { ...task, resultGroups: seed.fixed ? bandSets(task.id) : tierSets(task.id, seed.long) };
}

/**
 * Applies `flag`'s seed over its `base` seed, which `seedBase` writes; false for a flag that is
 * none of these.
 *
 * @param {object} content The lab world content.
 * @param {string} flag The `gatheringSystemMode` flag value.
 * @param {(content: object, flag: string) => void} seedBase The system-mode seeder.
 * @returns {boolean}
 */
export function seedRoutedPlayer(content, flag, seedBase) {
  const seed = ROUTED_PLAYER_SEEDS[flag];
  if (!seed) return false;
  if (seed.rename) {
    const [id, name] = seed.rename;
    content.components.find((entry) => entry.id === id).name = name;
    return true;
  }
  seedBase(content, seed.base);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  const check = system.gatheringCraftingCheck;
  if (seed.policy) check.failureResultPolicy = seed.policy;
  // A formula the gatherer's sheet reads, so the check card resolves it and Attempt stays on.
  if (!seed.sumUnder) check.routed.rollFormula = '1d20 + 4';
  if (seed.sumUnder) check.progressive.evaluation = { product: 'sum', direction: 'under' };
  if (seed.long) {
    const outcomes = check.routed.relativeOutcomes;
    outcomes.push({ id: 'hb-tier-legendary', name: 'Legendary', dc: 15, success: true });
  }
  slice.tasks = slice.tasks.map((task) => seededTask(task, seed));
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map((task) =>
    seededTask(task, seed)
  );
  if (seed.long) {
    const moonleaf = content.components.find((entry) => entry.id === 'hb-moonleaf');
    moonleaf.name = LONG_MOONLEAF;
  }
  if (seed.blind) {
    const key = `actor:Actor_${GATHERER}:${THICKET}:${FORAGE}`;
    const reveal = { environmentId: THICKET, taskId: FORAGE, scope: 'party' };
    content.actorFlags = {
      [GATHERER]: { fabricate: { gatheringState: { reveals: { [key]: reveal } } } },
    };
  }
  return true;
}
