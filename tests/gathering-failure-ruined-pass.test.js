/**
 * Decision 4 end to end: an attempt whose check passed but which an event, a breaking tool or
 * d100's `failureWithEvent` ended `failed` settles by the failure policy, read from the final
 * status and never from the check; the same passed check left standing refunds nothing.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';

const POOL_MAX = 10;
const NODE_MAX = 2;
const REFUND = { half: 1, none: COST };

const RUINS = [
  {
    name: 'a failure event on a passed check',
    failureStamina: 'half',
    passes: true,
    eventPolicy: 'failureWithEvent',
  },
  {
    name: 'a breaking tool on a passed check',
    failureStamina: 'none',
    passes: true,
    toolBreaks: true,
  },
  {
    name: "d100's failureWithEvent",
    failureStamina: 'half',
    passes: null,
    eventPolicy: 'failureWithEvent',
  },
];

async function attempt({ failureStamina, ...options }) {
  const world = economyWorld({
    policy: { failureStamina, failureDepletesNode: false },
    ...options,
  });
  const started = await world.start();
  const result = await world.execute(started);
  const effects = world
    .run(started.runId)
    .executionJournal.effects.map((effect) => effect.effectId);
  return { world, result, effects, started };
}

for (const { name, ...ruin } of RUINS) {
  test(`${name} settles by the failure policy`, async () => {
    const { world, result, effects, started } = await attempt(ruin);
    assert.equal(result.state, 'failed');
    const run = world.run(started.runId);
    if (ruin.eventPolicy) assert.equal(run.checkResult?.events?.length, 1, 'the event fired');
    if (ruin.passes) assert.equal(run.checkResult?.success, true, 'the check passed');
    assert.equal(world.stamina().current, POOL_MAX - COST + REFUND[ruin.failureStamina]);
    assert.equal(world.node()?.current, NODE_MAX, 'the start unit came back');
    assert.deepEqual(
      effects.filter((id) => ['refund', 'nodeRestore'].includes(id)),
      ['refund', 'nodeRestore']
    );
  });
}

test('the same passed check, left standing by its event, refunds nothing', async () => {
  const { world, result, effects, started } = await attempt({
    failureStamina: 'none',
    passes: true,
    eventPolicy: 'successWithEvent',
  });
  assert.equal(result.state, 'succeeded');
  assert.equal(world.run(started.runId).checkResult?.events?.length, 1, 'the event fired');
  assert.equal(world.stamina().current, POOL_MAX - COST);
  assert.equal(world.node()?.current, NODE_MAX - 1);
  assert.ok(!effects.includes('refund') && !effects.includes('nodeRestore'));
});
