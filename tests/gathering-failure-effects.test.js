/**
 * What a failed versioned attempt spends, across every pair of policy, node switch, node timing,
 * place, outcome and timing, against expectations computed here; then the named risky cases.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';

const POOL_MAX = 10;
const NODE_MAX = 2;
// Stamina returned from the charge of 3: the larger half is kept.
const REFUND = { absent: 0, full: 0, half: 1, none: 3 };

const DIMENSIONS = {
  policy: ['absent', 'full', 'half', 'none'],
  node: ['absent', 'on', 'off'],
  timing: ['onStart', 'onSuccess'],
  place: ['targeted', 'blind'],
  passes: [false, true],
  timed: [false, true],
};

/** Every combination, then a greedy subset covering every pair of values. */
function pairwiseCases() {
  const names = Object.keys(DIMENSIONS);
  let all = [{}];
  for (const name of names) {
    all = all.flatMap((partial) =>
      DIMENSIONS[name].map((value) => ({ ...partial, [name]: value }))
    );
  }
  const pairsOf = (entry) =>
    names.flatMap((a, i) => names.slice(i + 1).map((b) => `${a}=${entry[a]}|${b}=${entry[b]}`));
  const uncovered = new Set(all.flatMap(pairsOf));
  const chosen = [];
  while (uncovered.size > 0) {
    const best = all.reduce(
      (top, entry) => {
        const gain = pairsOf(entry).filter((pair) => uncovered.has(pair)).length;
        return gain > top.gain ? { entry, gain } : top;
      },
      { entry: null, gain: 0 }
    );
    chosen.push(best.entry);
    for (const pair of pairsOf(best.entry)) uncovered.delete(pair);
  }
  return chosen;
}

function policyOf({ policy, node }) {
  return {
    ...(policy !== 'absent' && { failureStamina: policy }),
    ...(node !== 'absent' && { failureDepletesNode: node === 'on' }),
  };
}

/**
 * The node units an attempt finally costs, a clear start unit kept or returned and a blind one
 * taken at maturity alike: a success-only task's only on success.
 */
function unitsTaken({ node, timing, passes }) {
  if (timing === 'onSuccess') return passes ? 1 : 0;
  return passes || node !== 'off' ? 1 : 0;
}

function expected(entry) {
  const refund = entry.passes ? 0 : REFUND[entry.policy];
  const returned = !entry.passes && entry.place === 'targeted' && entry.timing === 'onStart';
  return {
    stamina: POOL_MAX - COST + refund,
    node: NODE_MAX - unitsTaken(entry),
    refund: refund > 0,
    restore: returned && entry.node === 'off',
  };
}

async function settle(entry) {
  const world = economyWorld({
    selectionMode: entry.place,
    depletionTiming: entry.timing,
    policy: policyOf(entry),
    passes: entry.passes,
    timed: entry.timed,
  });
  const started = await world.start();
  const result = await world.execute(started);
  const effects = world
    .run(started.runId)
    .executionJournal.effects.map((effect) => effect.effectId);
  return { world, result, effects };
}

for (const entry of pairwiseCases()) {
  test(`a settled attempt spends what its policy says: ${JSON.stringify(entry)}`, async () => {
    const { world, result, effects } = await settle(entry);
    const want = expected(entry);
    assert.equal(result.state, entry.passes ? 'succeeded' : 'failed');
    assert.equal(world.stamina().current, want.stamina, 'stamina');
    assert.equal(world.node()?.current ?? NODE_MAX, want.node, 'node');
    assert.equal(effects.includes('refund'), want.refund, 'a refund only when above zero');
    assert.equal(effects.includes('nodeRestore'), want.restore, 'a restore only when owed');
    const order = ['economy', 'refund', 'nodeRestore', 'results'].filter((id) =>
      effects.includes(id)
    );
    assert.deepEqual(
      order,
      effects.filter((id) => order.includes(id)),
      'settled before results'
    );
  });
}

test('a blind task that keeps its node on failure takes none and releases its reservation', async () => {
  const world = economyWorld({
    selectionMode: 'blind',
    policy: { failureDepletesNode: false },
    passes: false,
  });
  await world.execute(await world.start());
  assert.equal(world.node()?.current ?? NODE_MAX, NODE_MAX);
  assert.equal(world.world.blindStore.list().length, 0);
});

test('a refund never lifts the pool above a maximum lowered during the run', async () => {
  const world = economyWorld({ policy: { failureStamina: 'none' }, passes: false });
  const started = await world.start();
  await world.world.richState.setActorStamina(world.world.actor, {
    systemId: 'system-blind',
    current: POOL_MAX - COST,
    maxOverride: 8,
  });
  await world.execute(started);
  assert.equal(world.stamina().current, 8);
  assert.deepEqual(world.effect(started.runId, 'refund').receipt, { refundedAmount: 1 });
});

test('a refund returns from what the pool was charged, not the task cost', async () => {
  const world = economyWorld({ policy: { failureStamina: 'none' }, passes: false });
  const { richState, actor } = world.world;
  const plan = richState.planAcceptedAttempt.bind(richState);
  // The pool falls to 1 after the gate, so the start can charge only 1 of its 3.
  richState.planAcceptedAttempt = async (args) => {
    const planned = await plan(args);
    await richState.setActorStamina(actor, { systemId: 'system-blind', current: 1 });
    return planned;
  };
  const started = await world.start();
  assert.equal(world.stamina().current, 0);
  richState.planAcceptedAttempt = plan;
  await world.execute(started);
  assert.equal(world.stamina().current, 1);
});

for (const selectionMode of ['targeted', 'blind']) {
  test(`a timed ${selectionMode} run settles by the policy it started with`, async () => {
    const world = economyWorld({
      selectionMode,
      policy: { failureStamina: 'none', failureDepletesNode: false },
      passes: false,
      timed: true,
    });
    const started = await world.start();
    Object.assign(world.check, { failureStamina: 'full', failureDepletesNode: true });
    await world.execute(started);
    assert.equal(world.stamina().current, POOL_MAX);
    assert.equal(world.node()?.current ?? NODE_MAX, NODE_MAX);
  });
}

test('a success adds no pool write, and a cancel returns nothing', async () => {
  const passed = economyWorld({ policy: { failureStamina: 'none' }, passes: true });
  await passed.execute(await passed.start());
  assert.equal(passed.stamina().poolWriteSeq, 1, 'only the start wrote the pool');

  const cancelled = economyWorld({
    policy: { failureStamina: 'none', failureDepletesNode: false },
  });
  const started = await cancelled.start();
  await cancelled.world.engine.cancelVersionedRun({
    actor: cancelled.world.actor,
    runId: started.runId,
    expectedRevision: started.run.runRevision,
    executionGrant: { token: 'cancel' },
    requestId: 'request-cancel',
  });
  assert.equal(cancelled.stamina().current, POOL_MAX - COST);
  assert.equal(cancelled.node().current, NODE_MAX - 1);
});

const posted = [];
afterEach(() => {
  posted.length = 0;
  delete globalThis.ChatMessage;
});

test('chat shows the net stamina an attempt cost', async () => {
  const create = async (data) => {
    posted.push(data);
  };
  Object.assign(globalThis, { ChatMessage: { getSpeaker: () => ({}), create } });
  const world = economyWorld({ policy: { failureStamina: 'half' }, passes: false, chat: true });
  await world.execute(await world.start());
  const [message] = posted;
  const stamina = message.content.match(/Stamina[^<]*<span class="[^"]*stat-value">(\d+)/);
  assert.equal(Number(stamina?.[1]), COST - REFUND.half);
});

test('under Always, a failed task with no failure set produces nothing', async () => {
  const world = economyWorld({ policy: { failureResultPolicy: 'always' }, passes: false });
  await world.execute(await world.start());
  assert.equal(world.world.created.length, 0);
});
