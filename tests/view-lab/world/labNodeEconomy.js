/**
 * The `gatheringSystemMode` lab flag's Economy tab states: Herbalism under d100 roll with resource
 * nodes on or off, the defaults for a new pool under each respawn rule, and Forage's pool full,
 * emptied for a restock, or none at all, for the Resource nodes card's strip.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const FORAGE = 'hb-task-forage';
const overTime = (rule) => ({
  policy: 'overTime',
  intervalUnit: 'days',
  intervalAmount: 1,
  ...rule,
});
const defaults = (respawn, pool = {}) => ({
  max: 4,
  depletionTiming: 'onSuccess',
  ...pool,
  respawn,
});
const FIXED = defaults(overTime({ gainMode: 'guaranteed', gainAmount: 2, intervalAmount: 3 }));

/** Each flag as the node switch, the stored defaults, and Forage's pool and grove count. */
const SEEDS = Object.freeze({
  'economy-nodes-off': {
    on: false,
    defaults: defaults(overTime({ gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 12 })),
  },
  'economy-nodes-on': { on: true, defaults: FIXED, pool: 'manual', grove: 2 },
  'economy-refill': {
    on: true,
    defaults: defaults(overTime({ gainMode: 'refill', intervalUnit: 'weeks' })),
  },
  'economy-dice': {
    on: true,
    defaults: defaults(overTime({ gainMode: 'expression', amountExpression: '1d3' })),
  },
  'economy-dice-invalid': {
    on: true,
    defaults: defaults(overTime({ gainMode: 'expression', amountExpression: 'two dice' })),
  },
  'economy-dice-data': {
    on: true,
    defaults: defaults(
      overTime({ gainMode: 'expression', amountExpression: '1d3 + @abilities.con.mod' })
    ),
  },
  'economy-chance': {
    on: true,
    defaults: defaults(overTime({ gainMode: 'chance', chance: 0.25, intervalUnit: 'hours' })),
  },
  'economy-singular': {
    on: true,
    defaults: defaults(overTime({ gainMode: 'guaranteed', gainAmount: 1 }), {
      max: 1,
      depletionTiming: 'onStart',
    }),
    pool: 'manual',
    grove: 1,
  },
  'economy-no-pools': { on: true, defaults: FIXED, pool: null },
  'economy-restock': { on: true, defaults: FIXED, pool: 'manual', grove: 0 },
});

/** Seeds `flag`'s Economy tab state and answers whether it was one. */
export function seedNodeEconomy(content, flag) {
  const seed = SEEDS[flag];
  if (!seed) return false;
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.resolutionMode = 'd100';
  slice.economy = {
    stamina: { enabled: false },
    nodes: { enabled: seed.on, defaults: structuredClone(seed.defaults) },
  };
  const nodes = seed.pool && { enabled: true, max: 3, respawn: { policy: seed.pool } };
  const pooled = (task) => {
    if (task.craftingSystemId !== LAB_SYSTEM_IDS.HERBALISM) return task;
    if (seed.pool === null) return { ...task, nodes: undefined };
    return task.id === FORAGE && nodes ? { ...task, nodes } : task;
  };
  slice.tasks = slice.tasks.map(pooled);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(pooled);
  if (seed.grove !== undefined) {
    const grove = content.environments.find((environment) => environment.id === 'hb-env-grove');
    grove.nodeRuntime = { ...grove.nodeRuntime, [FORAGE]: { current: seed.grove } };
  }
  return true;
}
