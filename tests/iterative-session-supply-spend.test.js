/**
 * A Crafting Session spends one of the character's sessions in the same actor write as its attempt
 * (`recipes-and-steps` § Session Supply on Crafting Sessions, `data-models` Session Supply Flag 4),
 * driven through the real `takeAction` command.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { forgeLibrary, iterativeCommandWorld } from './helpers/iterativeCommandWorld.js';

const RUNS = 'flags.fabricate.fabricate.craftingRuns';
const SUPPLY = 'flags.fabricate.fabricate.sessionSupply.forge';

async function supplyWorld(policy = { mode: 'gm', start: 2 }, options = {}) {
  const library = options.library ?? forgeLibrary();
  if (policy) library.sessionSupply = policy;
  const world = iterativeCommandWorld({ ...options, library });
  const started = await world.start();
  assert.equal(started.success, true, JSON.stringify(started));
  world.actor.updates.length = 0;
  return world;
}

/** The actor writes that carried a supply entry, each as its list of update paths. */
const supplyWrites = (world) => world.actor.updates.filter((paths) => paths.includes(SUPPLY));

/** `blast` lifts heat to 3, so one `stoke` meets the goal and settles through the journal. */
async function toTheGoal(world) {
  const blast = await world.take('blast');
  assert.equal(blast.success, true, JSON.stringify(blast));
  world.actor.updates.length = 0;
}

describe('a Crafting Session spends one session in its own run write', () => {
  it('writes the spend and the attempt in one actor.update on the single-write path', async () => {
    const world = await supplyWorld();
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(world.supply(), { available: 1, accruedThrough: 1000 });
    assert.deepEqual(world.actor.updates, [[RUNS, SUPPLY]], 'one update, both paths');
  });

  it('writes the spend with record-attempt in one actor.update on the journalled path', async () => {
    const world = await supplyWorld();
    await toTheGoal(world);
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(reply.iterative.stepEnd?.kind, 'success');
    assert.deepEqual(world.supply(), { available: 1, accruedThrough: 1000 });
    assert.deepEqual(supplyWrites(world), [[RUNS, SUPPLY]], 'one spend, inside the run write');
  });

  it('spends nothing for a free action or under mode none', async () => {
    const limited = await supplyWorld();
    assert.equal((await limited.take('idle')).success, true);
    assert.equal(limited.supply(), undefined, 'a free action writes no supply');
    const unlimited = await supplyWorld(null);
    assert.equal((await unlimited.take('stoke')).success, true);
    assert.equal(unlimited.supply(), undefined, 'mode none writes no supply');
    assert.deepEqual([...supplyWrites(limited), ...supplyWrites(unlimited)], []);
  });

  it('uses the inspection world time for the spend, never a second read', async () => {
    const world = await supplyWorld({ mode: 'time', every: 1, unit: 'hours', bankLimited: false });
    world.setSupply({ available: 1, accruedThrough: 1000 });
    world.beforePersist(() => {
      game.time.worldTime = 1000 + 5 * 3600;
    });
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(world.supply(), { available: 0, accruedThrough: 1000 });
  });
});

describe('an empty or unreadable supply refuses with nothing written', () => {
  it('refuses session-supply-empty before the costs are priced', async () => {
    const heaveWorld = async (start) => {
      const library = forgeLibrary();
      library.actions.find((action) => action.id === 'heave').usesSession = true;
      library.sessionSupply = { mode: 'gm', start };
      const world = iterativeCommandWorld({ library, fuel: 2 });
      assert.equal((await world.start()).success, true);
      return world;
    };
    const funded = await heaveWorld(1);
    assert.equal((await funded.take('heave')).reason, 'cost-unaffordable', 'the positive control');
    const empty = await heaveWorld(0);
    const revision = empty.revision();
    assert.equal((await empty.take('heave')).reason, 'session-supply-empty');
    assert.equal(empty.revision(), revision);
    assert.equal(empty.supply(), undefined);
  });

  it('refuses a checked action before any check is prepared or rolled', async () => {
    const world = await supplyWorld({ mode: 'gm', start: 0 });
    const reply = await world.take('hammer');
    assert.equal(reply.reason, 'session-supply-empty', JSON.stringify(reply));
    assert.equal(Object.hasOwn(reply, 'rollHandoff'), false);
    assert.equal(Object.hasOwn(reply, 'checkRequired'), false);
    assert.deepEqual(world.messages, [], 'no roll was posted');
    const described = await world.service.handleRequest(
      {
        requestId: 'describe-1',
        sessionId: 'raw-session',
        actorUuid: world.actor.uuid,
        runType: 'crafting',
        runId: world.runId,
        expectedRevision: world.revision(),
        action: 'takeAction',
        payload: { actionId: 'hammer', attemptId: 'leg' },
      },
      'gm'
    );
    assert.equal(described.reason, 'session-supply-empty', JSON.stringify(described));
    assert.equal(Object.hasOwn(described, 'prepareToken'), false, 'no token was issued');
  });

  it('refuses a single-write take whose supply was emptied after inspection', async () => {
    const world = await supplyWorld({ mode: 'gm', start: 1 });
    const revision = world.revision();
    world.beforePersist(() => world.setSupply({ available: 0, accruedThrough: 1000 }));
    const reply = await world.take('stoke');
    assert.equal(reply.reason, 'session-supply-empty', JSON.stringify(reply));
    assert.equal(world.revision(), revision, 'the attempt was not written');
    assert.equal(world.stepState().attemptCount, 0);
    assert.deepEqual(world.actor.updates, []);
  });

  it('refuses a single-write take whose policy became unreadable after inspection', async () => {
    const world = await supplyWorld({ mode: 'gm', start: 1 });
    const revision = world.revision();
    world.beforePersist(() => {
      world.system.iterative.sessionSupply = { mode: 'gm', every: 0 };
    });
    const reply = await world.take('stoke');
    assert.equal(reply.reason, 'session-supply-unavailable', JSON.stringify(reply));
    assert.equal(world.revision(), revision);
    assert.equal(world.supply(), undefined);
  });

  it('floors a journalled spend at zero rather than strand the authority', async () => {
    const world = await supplyWorld({ mode: 'gm', start: 1 });
    await toTheGoal(world);
    world.beforePersist(() => world.setSupply({ available: 0, accruedThrough: 1000 }));
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(reply.recoveryRequired, undefined);
    assert.equal(world.supply().available, 0);
    assert.equal(world.run().executionJournal.status, 'committed');
    const next = await world.begin();
    assert.equal(next.success, true, `the authority stays available: ${JSON.stringify(next)}`);
  });

  it('spends a journalled session under the inspected policy, the live one unreadable', async () => {
    const world = await supplyWorld({ mode: 'gm', start: 1 });
    await toTheGoal(world);
    world.beforePersist(() => {
      world.system.iterative.sessionSupply = { mode: 'gm', every: 0 };
    });
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(reply.recoveryRequired, undefined);
    assert.deepEqual(world.supply(), { available: 0, accruedThrough: 1000 });
    assert.equal(world.run().executionJournal.status, 'committed');
    world.system.iterative.sessionSupply = { mode: 'gm', start: 1 };
    const next = await world.begin();
    assert.equal(next.success, true, `the authority stays available: ${JSON.stringify(next)}`);
  });

  it('uses the inspection world time for a journalled spend, never a second read', async () => {
    const world = await supplyWorld({ mode: 'time', every: 1, unit: 'hours', bankLimited: false });
    await toTheGoal(world);
    world.setSupply({ available: 1, accruedThrough: 1000 });
    world.beforePersist(() => {
      game.time.worldTime = 1000 + 5 * 3600;
    });
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(reply.iterative.stepEnd?.kind, 'success');
    assert.deepEqual(world.supply(), { available: 0, accruedThrough: 1000 });
  });

  it('refuses a stale revision with the supply unchanged', async () => {
    const world = await supplyWorld();
    const revision = world.revision();
    await world.bumpRevision();
    const reply = await world.take('stoke', { expectedRevision: revision });
    assert.equal(reply.reason, 'stale-run');
    assert.equal(world.supply(), undefined);
  });
});

describe('the supply under concurrency, replay and refunds', () => {
  it('lets exactly one of two takes on two runs spend the last session', async () => {
    const world = await supplyWorld({ mode: 'gm', start: 1 });
    const second = await world.secondRun();
    assert.ok(second, 'the second run started');
    world.actor.updates.length = 0;
    const replies = await Promise.all([
      world.take('stoke'),
      world.take('stoke', { runId: second }),
    ]);
    assert.deepEqual(
      replies.map((reply) => reply.success === true).sort((a, b) => a - b),
      [false, true]
    );
    assert.equal(replies.find((reply) => !reply.success).reason, 'session-supply-empty');
    assert.equal(supplyWrites(world).length, 1, 'one supply write');
    assert.equal(world.supply().available, 0);
  });

  it('lets one of two journalled takes spend the last session, the other refused', async () => {
    const world = await supplyWorld({ mode: 'gm', start: 1 });
    const second = await world.secondRun();
    assert.ok(second, 'the second run started');
    for (const runId of [world.runId, second]) {
      const blast = await world.take('blast', { runId });
      assert.equal(blast.success, true, JSON.stringify(blast));
    }
    world.actor.updates.length = 0;
    const runIds = [world.runId, second];
    const replies = await Promise.all(runIds.map((runId) => world.take('stoke', { runId })));
    const won = replies.findIndex((reply) => reply.success === true);
    assert.notEqual(won, -1, JSON.stringify(replies));
    const lost = replies[1 - won];
    assert.equal(replies[won].iterative.stepEnd?.kind, 'success', 'the winner settled its journal');
    assert.equal(lost.reason, 'session-supply-empty', JSON.stringify(lost));
    assert.equal(lost.recoveryRequired, undefined);
    assert.equal(world.run(runIds[1 - won]).steps[0].iterative.attemptCount, 1, 'only the blast');
    assert.equal(supplyWrites(world).length, 1, 'the floored spend was never written twice');
    assert.equal(world.supply().available, 0);
  });

  for (const order of ['spend first', 'grant first']) {
    it(`ends at start - 1 + delta with a grant and a spend enqueued together, ${order}`, async () => {
      const world = await supplyWorld({ mode: 'gm', start: 2 });
      const spend = () => world.take('stoke');
      const grant = () => world.adjust([{ actorId: world.actor.id, delta: 3 }]);
      const replies = await Promise.all(
        order === 'spend first' ? [spend(), grant()] : [grant(), spend()]
      );
      assert.ok(
        replies.every((reply) => reply.success),
        JSON.stringify(replies)
      );
      assert.equal(world.supply().available, 2 - 1 + 3);
    });
  }

  it('spends nothing on a replayed Attempt id, from the log or compacted', async () => {
    const library = forgeLibrary();
    library.actions.find((action) => action.id === 'idle').usesSession = true;
    const world = await supplyWorld({ mode: 'gm', start: 40 }, { library });
    const revisions = [];
    for (let n = 1; n <= 27; n += 1) {
      revisions.push(world.revision());
      await world.take('idle', { attemptId: `a-${n}` });
    }
    const left = world.supply().available;
    assert.equal(left, 40 - 27);
    const logged = await world.take('idle', {
      attemptId: 'a-27',
      expectedRevision: revisions[26],
    });
    assert.equal(logged.replayed, true);
    const folded = await world.take('idle', { attemptId: 'a-1', expectedRevision: revisions[0] });
    assert.equal(folded.reason, 'stale-run', 'a compacted id is held by its stale revision');
    assert.equal(world.supply().available, left);
  });

  it('refunds no session on a cancel with refunds on or a terminal failure', async () => {
    const cancelled = await supplyWorld();
    await cancelled.take('stoke');
    const cancel = await cancelled.cancel();
    assert.equal(cancel.success, true, JSON.stringify(cancel));
    assert.equal(cancelled.supply().available, 1);
    const failed = await supplyWorld({ mode: 'gm', start: 2 }, { fuel: 1 });
    const ended = await failed.take('stoke');
    assert.equal(ended.iterative?.stepEnd?.kind, 'failure', JSON.stringify(ended));
    assert.equal(failed.supply().available, 1);
  });
});
