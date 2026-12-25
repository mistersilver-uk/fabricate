/**
 * Overlapping `gatheringState` writers on one actor, in a world whose flag writes show only once
 * acknowledged. Each case also runs with the queue bypassed, to prove the world would lose the
 * update the queue keeps.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { makeRichState } from './helpers/gathering.js';
import { createPoolWorld } from './helpers/gatheringPoolWorld.js';

const HOUR = 3600;

function staminaConfig() {
  const stamina = { enabled: true, regen: { policy: 'overTime', unit: 'hours', amount: 5 } };
  const system = { economy: { stamina, nodes: { enabled: false } } };
  return { systems: { 'sys-a': system, 'sys-b': structuredClone(system) } };
}

const STORED = {
  stamina: {
    'sys-a': { current: 10, max: 20, lastRegenWorldTime: 0 },
    'sys-b': { current: 4, max: 10, lastRegenWorldTime: 0 },
  },
};

/** Start every writer before any write is acknowledged, then settle them all. */
async function overlap(bypassQueue) {
  const world = createPoolWorld();
  const actor = world.actor({ bypassQueue, flags: { gatheringState: STORED } });
  const { service } = makeRichState({ config: staminaConfig() });
  await world.settle(
    service.adjustActorStamina(actor, { systemId: 'sys-a', delta: -2 }),
    service.regenerateActorStamina({ actor, systemId: 'sys-a', worldTime: HOUR }),
    service.setActorStamina(actor, { systemId: 'sys-b', current: 9 }),
    service.staminaService.spendForCommit({
      actor,
      systemId: 'sys-b',
      task: { staminaCost: 3 },
      resolveCost: async () => 3,
    }),
    service.revealTask(actor, { environmentId: 'env-a', taskId: 'task-a', scope: 'actor' })
  );
  return { world, state: actor.getFlag('fabricate', 'gatheringState') };
}

test('overlapping GM set, adjust, regeneration, spend and reveal on two systems all land', async () => {
  const { state } = await overlap(false);
  assert.equal(state.stamina['sys-a'].current, 13, 'adjust and regeneration both land');
  assert.equal(state.stamina['sys-a'].lastRegenWorldTime, HOUR);
  assert.equal(state.stamina['sys-b'].current, 6, 'the spend lands after the GM set');
  assert.equal(Object.keys(state.reveals).length, 1, 'the reveal lands beside the pools');
  assert.equal(state.history.length, 4, 'every stamina writer records its event');
});

test('with the queue bypassed the same overlap loses updates', async () => {
  const { state } = await overlap(true);
  // Every writer reads the unacknowledged state, so each later write replaces an earlier one.
  assert.equal(state.stamina['sys-a'].current, 15, 'the adjustment is lost under the regeneration');
  assert.equal(state.stamina['sys-b'].current, 1, 'the GM set is lost under the spend');
  assert.equal(state.history.length, 1, 'three of the four history events are lost');
});

test('every writer sends only the pool and fields it changes, never the whole flag', async () => {
  const { world } = await overlap(false);
  assert.equal(world.writes.actor.length, 5, 'one document update per change');
  for (const { value } of world.writes.actor) {
    const pools = Object.keys(value.stamina ?? {});
    assert.ok(pools.length <= 1, 'a write names at most one pool');
    assert.ok(!(value.stamina && value.reveals), 'a stamina write never re-sends the reveals');
    assert.ok(!('nodes' in value), 'no unrelated branch is re-sent');
  }
});
