/**
 * The `gatheringSystemMode` seeds for what Cut Icecap Fronds consumes on each attempt: the editor's
 * Consumed card over a component, an essence total, a tag set read Any and one read All, an
 * any-one-of group and a component the system lost, and the player page with a group the gatherer
 * cannot pay for, its Tools cleared so that is the one reason: alone, or with every character as a
 * Component Source, when Idrin's Moonleaf pays, and with stamina and realms on as well, for the
 * fullest Gathering header.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const ICECAP = 'hb-task-icecap';

/** Herbalism with a stamina pool and realms, the party at Frostmark, so the header shows both. */
function turnOnStaminaAndRealms(content) {
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.economy = { ...slice.economy, stamina: { enabled: true, max: '10', start: '10' } };
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  system.gatheringRealmSettings = { enabled: true };
  content.labPartyRealmIds = ['hb-realm-frostmark'];
}
const component = (componentId, quantity = 1) => ({
  quantity,
  match: { type: 'component', componentId },
});
const tags = (list, tagMatch, quantity = 1) => ({
  quantity,
  match: { type: 'tags', tags: list, tagMatch },
});
// Neither member is in the gatherer's lab inventory, so the group is short.
const SHORT_GROUP = {
  id: 'lab-consumed-moonleaf-or-ember',
  options: [component('hb-moonleaf', 2), component('hb-emberbloom')],
};

/** Each flag value as the task's `consumedRequirements`, and whether its Tools are cleared. */
export const CONSUMED_SEEDS = Object.freeze({
  'consumed-empty': { requirements: [] },
  'consumed-editor': {
    requirements: [
      { id: 'lab-consumed-vial', options: [component('hb-empty-vial', 2)] },
      {
        id: 'lab-consumed-fire',
        options: [{ quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 3 } }],
      },
      { id: 'lab-consumed-reagent', options: [tags(['reagent'], 'any', 2)] },
      { id: 'lab-consumed-fungus', options: [tags(['fungus', 'solvent'], 'all')] },
      SHORT_GROUP,
      { id: 'lab-consumed-retired', options: [component('hb-comp-retired')] },
    ],
  },
  'consumed-blocked': { requirements: [SHORT_GROUP], clearTools: true, alone: true },
  'consumed-companion': { requirements: [SHORT_GROUP], clearTools: true },
  'consumed-full-header': { requirements: [SHORT_GROUP], clearTools: true, fullHeader: true },
});

/**
 * Writes the seed's Consumed requirements onto Cut Icecap Fronds.
 *
 * @param {object} content The lab world content.
 * @param {object} seed An entry of {@link CONSUMED_SEEDS}; `alone` selects no Component Source.
 */
export function seedConsumed(content, seed) {
  const { requirements, clearTools = false, alone = false, fullHeader = false } = seed;
  if (alone) content.labComponentSources = [];
  if (fullHeader) turnOnStaminaAndRealms(content);
  const fields = {
    consumedRequirements: requirements,
    ...(clearTools && { toolIds: [], toolAlternatives: [] }),
  };
  const seeded = (task) => (task.id === ICECAP ? { ...task, ...fields } : task);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.tasks = slice.tasks.map(seeded);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(seeded);
}
