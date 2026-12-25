/**
 * The `gatheringSystemMode` lab flag's resource-node states: Prospect the Seam, Smithing's only
 * pooled task, stored with each respawn rule, without a pool under stored node pool defaults, or
 * with Smithing's resource nodes switched off.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const PROSPECT = 'sm-task-prospect';
const overTime = (rule) => ({
  policy: 'overTime',
  intervalUnit: 'days',
  intervalAmount: 1,
  ...rule,
});
// Copied by Add node pool: five nodes, used on success, refilled every 12 hours.
const DEFAULTS = Object.freeze({
  max: 5,
  depletionTiming: 'onSuccess',
  respawn: { policy: 'overTime', gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 12 },
});

const SEEDS = Object.freeze({
  'nodes-no-pool': { pool: null, defaults: DEFAULTS },
  'nodes-fixed': {
    respawn: overTime({ gainMode: 'guaranteed', gainAmount: 3, intervalAmount: 2 }),
  },
  'nodes-refill': {
    respawn: overTime({ gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 6 }),
  },
  'nodes-dice': { respawn: overTime({ gainMode: 'expression', amountExpression: '1d3' }) },
  'nodes-dice-invalid': {
    respawn: overTime({ gainMode: 'expression', amountExpression: 'two dice' }),
  },
  'nodes-interval-zero': { respawn: overTime({ gainMode: 'guaranteed', intervalAmount: 0 }) },
  'nodes-off': { pool: null, off: true },
  'nodes-off-kept': { off: true },
});

/** Seeds `flag`'s node state and answers whether it was one. */
export function seedNodePoolState(content, flag) {
  const seed = SEEDS[flag];
  if (!seed) return false;
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.SMITHING];
  slice.economy = {
    nodes: {
      enabled: !seed.off,
      ...(seed.defaults && { defaults: structuredClone(seed.defaults) }),
    },
  };
  const pooled = (task) => {
    if (task.id !== PROSPECT) return task;
    if (seed.pool === null) return { ...task, nodes: undefined };
    return seed.respawn ? { ...task, nodes: { ...task.nodes, respawn: seed.respawn } } : task;
  };
  slice.tasks = slice.tasks.map(pooled);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(pooled);
  return true;
}
