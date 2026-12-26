/**
 * The `gatheringSystemMode` seeds for any-one-of Tool groups on Cut Icecap Fronds: the editor's
 * Required tools card over a single Tool and a group with a member the library lost, and the player
 * page with the group met by its second member, by both, or by neither.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const ICECAP = 'hb-task-icecap';
const GATHERER = 'lab-actor-brenna';
const GROUP = 'lab-icecap-glass-or-stone';

/** Each flag value as the task's Tool references and the stacks the gatherer holds besides. */
export const TOOL_ALTERNATIVE_SEEDS = Object.freeze({
  'tool-alternatives-editor': {
    toolIds: ['hb-tool-mortar'],
    members: ['hb-tool-alembic', 'hb-tool-retired'],
    stacks: {},
  },
  'tool-alternatives-second': {
    toolIds: [],
    members: ['hb-tool-alembic', 'hb-tool-mortar'],
    stacks: { 'hb-tool-mortar': 1 },
  },
  'tool-alternatives-both': {
    toolIds: [],
    members: ['hb-tool-alembic', 'hb-tool-mortar'],
    stacks: { 'hb-tool-alembic': 1, 'hb-tool-mortar': 1 },
  },
  'tool-alternatives-none': {
    toolIds: [],
    members: ['hb-tool-alembic', 'hb-tool-mortar'],
    stacks: {},
  },
});

/**
 * Writes the seed's Tool references onto Cut Icecap Fronds and the gatherer's extra stacks, which
 * `buildCastActors` adds to the lab inventory.
 *
 * @param {object} content The lab world content.
 * @param {object} seed An entry of {@link TOOL_ALTERNATIVE_SEEDS}.
 */
export function seedToolAlternatives(content, seed) {
  const tools = { toolIds: seed.toolIds, toolAlternatives: [{ id: GROUP, toolIds: seed.members }] };
  const seeded = (task) => (task.id === ICECAP ? { ...task, ...tools } : task);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.tasks = slice.tasks.map(seeded);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(seeded);
  content.labActorStacks = { [GATHERER]: seed.stacks };
}
