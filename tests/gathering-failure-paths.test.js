/**
 * Failure settlement through the engine on the paths the policy matrix does not take: each
 * resolution mode, a node a world-time respawn refilled, the cancel of another run, a run from
 * before the policy, and a place or system deleted before maturity.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { COST, economyWorld, mergingActor, TASK_ID } from './helpers/gatheringEconomyWorld.js';

const POOL_MAX = 10;
const NODE_MAX = 2;
const HOUR = 3600;
const HALF = { failureStamina: 'half' };
const SETTLING = ['refund', 'nodeRestore'];

const effectIds = (world, runId) =>
  world.run(runId).executionJournal.effects.map((effect) => effect.effectId);

const MODES = [
  ['d100 by its failure rule', { check: { d100: { failureRule: 'threshold', failureBelow: 50 } } }],
  ['routed', { mode: 'routed', passes: false }],
  ['progressive', { mode: 'progressive', passes: false }],
  ['a timed Simple check', { mode: 'simple', passes: false, timed: true }],
];

for (const [name, options] of MODES) {
  test(`a failed ${name} attempt under half settles once`, async () => {
    const world = economyWorld({ policy: HALF, ...options });
    const started = await world.start();
    const first = await world.execute(started);
    const replayed = await world.execute(started);
    assert.deepEqual([first.state, replayed.state], ['failed', 'failed']);
    assert.equal(world.stamina().current, POOL_MAX - COST + 1);
    assert.equal(world.stamina().poolWriteSeq, 2, 'the start and one refund');
    assert.equal(effectIds(world, started.runId).filter((id) => id === 'refund').length, 1);
  });
}

test('a Simple task with its check off never fails, so nothing is refunded', async () => {
  const world = economyWorld({ policy: HALF, passes: false, check: { enabled: false } });
  const started = await world.start();
  assert.equal((await world.execute(started)).state, 'succeeded');
  assert.equal(world.stamina().current, POOL_MAX - COST);
  assert.ok(!effectIds(world, started.runId).includes('refund'));
});

for (const [rule, gain] of [
  ['fixed(2)', { gainMode: 'guaranteed', gainAmount: '2' }],
  ['refill', { gainMode: 'refill' }],
]) {
  test(`a restore after a ${rule} respawn refilled the pool is capped at its max`, async () => {
    const respawn = { policy: 'overTime', intervalSeconds: HOUR, ...gain };
    const policy = { failureDepletesNode: false };
    const world = economyWorld({ policy, passes: false, timed: true, respawn });
    const started = await world.start();
    const [environment] = world.world.environments;
    const respawnNow = () =>
      world.world.richState.respawnNodes({ environment, worldTime: world.world.clock.worldTime });
    await respawnNow();
    world.world.clock.worldTime += HOUR;
    await respawnNow();
    assert.equal(world.node().current, NODE_MAX, 'the respawn refilled the pool');
    await world.execute(started);
    assert.equal(world.node().current, NODE_MAX);
    assert.deepEqual(world.effect(started.runId, 'nodeRestore').receipt, {
      restored: 0,
      remaining: NODE_MAX,
    });
  });
}

test("a refund and restore overlapping the cancel of another actor's run on the pool: all land", async () => {
  const policy = { failureStamina: 'none', failureDepletesNode: false };
  const world = economyWorld({ policy, passes: false, timed: true });
  const otherActor = mergingActor({ id: 'actor-other', uuid: 'Actor.actor-other' });
  const failing = await world.start();
  const other = await world.start({ actor: otherActor, token: 'start-other' });
  await Promise.all([
    world.execute(failing),
    world.world.engine.cancelVersionedRun({
      actor: otherActor,
      runId: other.runId,
      expectedRevision: other.run.runRevision,
      executionGrant: { token: 'cancel-other' },
      requestId: 'request-cancel-other',
    }),
  ]);
  const statusOf = (actor, runId) =>
    world.world.runManager.getRunHistory(actor).find((record) => record.id === runId)?.status;
  assert.deepEqual(
    [statusOf(world.world.actor, failing.runId), statusOf(otherActor, other.runId)],
    ['failed', 'cancelled']
  );
  assert.equal(world.stamina().current, POOL_MAX, 'the failed run got its whole charge back');
  const otherPool = otherActor.flags.fabricate.gatheringState.stamina[world.world.systems[0].id];
  assert.equal(otherPool.current, POOL_MAX - COST, 'the cancelled run kept its charge');
  assert.equal(world.node().current, NODE_MAX - 1, "one unit back, the cancelled run's kept");
});

/** The stored run's start economy effect and start snapshot, to age them as an older run's. */
function storedStart(world, runId) {
  const run = world.world.actor.flags.fabricate.gatheringRuns.active[runId];
  const economy = run.executionJournal.effects.find((effect) => effect.effectId === 'economy');
  return { economy, check: run.economyEvidence.runtimeSnapshot.check };
}

const RETURN_ALL = { failureStamina: 'none', failureDepletesNode: false };

test('a run whose start receipt predates the charge refunds nothing, and finishes', async () => {
  const world = economyWorld({ policy: RETURN_ALL, passes: false, timed: true });
  const started = await world.start();
  delete storedStart(world, started.runId).economy.receipt.stamina.charged;
  assert.equal((await world.execute(started)).state, 'failed');
  assert.equal(world.stamina().current, POOL_MAX - COST);
  assert.ok(!effectIds(world, started.runId).includes('refund'));
});

test('a run whose snapshot predates the policy fields keeps its charge and its node', async () => {
  const world = economyWorld({ policy: RETURN_ALL, passes: false, timed: true });
  const started = await world.start();
  const { check } = storedStart(world, started.runId);
  delete check.failureStamina;
  delete check.failureDepletesNode;
  assert.equal((await world.execute(started)).state, 'failed');
  assert.equal(world.stamina().current, POOL_MAX - COST);
  assert.equal(world.node().current, NODE_MAX - 1);
  assert.ok(effectIds(world, started.runId).every((id) => !SETTLING.includes(id)));
});

for (const gone of ['system', 'environment']) {
  test(`a run whose ${gone} was deleted before maturity is cancelled, settling nothing`, async () => {
    const policy = { failureStamina: 'none', failureDepletesNode: false };
    const world = economyWorld({ policy, passes: false, timed: true });
    const started = await world.start();
    const [environment] = world.world.environments;
    if (gone === 'system') world.world.systems.length = 0;
    else world.world.environments.shift();
    const result = await world.execute(started);
    assert.equal(result.state, 'cancelled');
    assert.ok(result.blockedReasons.some((reason) => reason.code === 'MISSING_REFERENCE'));
    assert.equal(world.stamina().current, POOL_MAX - COST);
    assert.equal(environment.nodeRuntime[TASK_ID].current, NODE_MAX - 1);
  });
}

test('a run whose start predates the economy plan refunds and restores nothing', async () => {
  const world = economyWorld({ policy: RETURN_ALL, passes: false, timed: true });
  const started = await world.start();
  const { economy } = storedStart(world, started.runId);
  economy.planned = { phase: economy.planned.phase };
  assert.equal((await world.execute(started)).state, 'failed');
  assert.equal(world.stamina().current, POOL_MAX - COST);
  assert.equal(world.node().current, NODE_MAX - 1);
  assert.ok(effectIds(world, started.runId).every((id) => !SETTLING.includes(id)));
});
