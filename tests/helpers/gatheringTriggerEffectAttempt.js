/**
 * One versioned gathering attempt whose fired triggers carry world effects, through the engine's
 * own start and execute commands, with the trigger builders the settlement tests share.
 */
import assert from 'node:assert/strict';

import { COST, economyWorld } from './gatheringEconomyWorld.js';

export const POOL_MAX = 10;
export const NODE_MAX = 2;
export const ALWAYS = { type: 'rollTotal', operator: '>=', value: 1 };
export const NEVER = { type: 'rollTotal', operator: '>', value: 100 };

export const trigger = (id, effects, condition = ALWAYS) => ({
  id,
  condition,
  outcome: 'none',
  breakTools: false,
  tierStep: { mode: 'none', steps: 1, tierId: null },
  ...effects,
});
export const change = (id, amount, condition = ALWAYS) =>
  trigger(id, { stamina: { mode: 'change', amount } }, condition);
export const REFUND_ALL = trigger('refund-all', { stamina: { mode: 'refundAll' } });
export const DEPLETES = trigger('depletes', { depletesNode: true });

/** Stamina flag writes from now on. */
export function countStaminaWrites({ world }) {
  let count = 0;
  const setFlag = world.actor.setFlag;
  world.actor.setFlag = async function counting(...args) {
    if (args[1] === 'gatheringState') count += 1;
    return setFlag.apply(this, args);
  };
  return () => count;
}

/** One attempt; `afterStart` runs between the start and the execute, as a GM's edit would. */
export async function attempt({ afterStart = null, ...options }) {
  const economy = economyWorld({ passes: true, ...options });
  const started = await economy.start();
  assert.equal(economy.stamina().current, POOL_MAX - (options.cost ?? COST), 'the start charged');
  await afterStart?.(economy);
  const writes = countStaminaWrites(economy);
  const result = await economy.execute(started);
  const refund = economy.effect(started.runId, 'refund');
  return { economy, result, refund, runId: started.runId, staminaWrites: writes() };
}
