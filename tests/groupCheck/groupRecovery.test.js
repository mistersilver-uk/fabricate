/**
 * A GM closing a crafting group check whose host run's journal was interrupted
 * (`data-models/spec.md` § Group Check Recovery), through the real Journal command service and
 * engine. The recipe spends two ore, and a `coinWorld` stage also 5 gp of a 20 gp wallet.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { USERS, groupCraftWorld } from './groupCraftWorld.js';
import { coinWorld, journalPhases, once, quiet, reloadPoint } from './groupFaults.js';

const STAGED = { rollShape: 'stages', stages: [{ id: 'a' }, { id: 'b' }] };
const ONE_ROLL_OFF = { help: { min: 0 }, setAside: false };
const drop = (message) => () => {
  throw new Error(message);
};

const closeFacts = ({ refunded, partialRefund, detail }) => [
  refunded,
  partialRefund,
  detail.uncertain,
];

/** A staged check with `setAside` off, whose first stage roll was cut after its take and spend. */
async function cutTake(options = {}) {
  const world = coinWorld({
    group: { ...STAGED, setAside: false },
    skills: { starter: 10, ana: 10 },
    ...options,
  });
  await world.start({});
  once(world.manager, 'markStepStarted', drop('the stage start was lost'));
  await quiet(() => world.contribute(world.ana, 'stage:a', USERS.p2));
  await world.reconcile();
  return world;
}

describe('a reload between two effects of a take', () => {
  it('leaves a planned journal that only a GM cancel closes, returning what was taken', async () => {
    const world = groupCraftWorld({ group: { ...STAGED, setAside: false } });
    await world.start({});
    const point = reloadPoint(
      world,
      (journal) =>
        journalPhases(journal).join(',') ===
        'consumeIngredients:applied,startCraftingStage:applying'
    );
    await world.contribute(world.ana, 'stage:a', USERS.p2);
    assert.equal(point.reached(), true);
    point.reload();
    assert.deepEqual(
      [world.hostRun().executionJournal.status, world.ore()],
      ['planned', { 'smith-ore': 3 }]
    );
    assert.equal(
      (await world.contribute(world.ana, 'stage:a', USERS.p2)).reason,
      'check-recovering'
    );
    assert.equal((await world.cancel()).reason, 'check-recovering');
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual(
      [closed.success, closed.refunded, world.ore()],
      [true, true, { 'smith-ore': 5 }]
    );
    const archived = world.historyRun();
    assert.deepEqual([archived.status, archived.groupCheck.status], ['cancelled', 'cancelled']);
  });

  it('moves the journal whole to recoveredExecutionJournal, leaving no key of it behind', async () => {
    const world = await cutTake();
    const interrupted = structuredClone(world.hostRun().executionJournal);
    await world.cancel(USERS.gm);
    const archived = world.historyRun();
    assert.deepEqual(archived.recoveredExecutionJournal, interrupted);
    assert.deepEqual(archived.executionJournal.intent, {
      kind: 'groupCancel',
      returning: true,
      status: 'cancelled',
      closeReason: 'cancelled',
      uncertain: false,
      partial: false,
    });
  });
});

describe('a GM closing an interrupted take', () => {
  it('returns the applied take and refunds its coin once, though the archive fails first', async () => {
    const world = await cutTake();
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 3 }, 15]);
    once(world.manager, 'completeRun', drop('the archive was lost'));
    const first = await quiet(() => world.cancel(USERS.gm));
    assert.equal(first.success, false);
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 5 }, 20]);
    await world.reconcile();
    assert.equal((await world.cancel()).reason, 'check-recovering', 'still a GM close only');
    const retried = await world.cancel(USERS.gm);
    assert.deepEqual(
      [retried.success, retried.refunded, retried.partialRefund],
      [true, true, false]
    );
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 5 }, 20], 'returned once');
    assert.equal(world.historyRun().status, 'cancelled');
  });

  it('refunds the coin on a retry when the return of the materials was not acknowledged', async () => {
    const world = await cutTake();
    once(world.starter.items[0], 'update', async function (real, ...args) {
      await real.apply(world.starter.items[0], args);
      throw new Error('the answer was lost');
    });
    const first = await quiet(() => world.cancel(USERS.gm));
    assert.equal(first.success, false);
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 5 }, 15]);
    await world.reconcile();
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual(closeFacts(closed), [false, true, true]);
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 5 }, 20]);
  });

  it('returns the stack an interrupted take confirmed, and says the rest is uncertain', async () => {
    const world = groupCraftWorld({
      ore: 1,
      group: { ...STAGED, setAside: false },
      skills: { starter: 10, ana: 10 },
    });
    const [first] = world.starter.items;
    await world.starter.createEmbeddedDocuments('Item', [
      { name: first.name, flags: structuredClone(first.flags), system: { quantity: 1 } },
    ]);
    await world.start({});
    const second = world.starter.items[1];
    for (const method of ['update', 'delete']) once(second, method, drop('the write was lost'));
    await quiet(() => world.contribute(world.ana, 'stage:a', USERS.p2));
    await world.reconcile();
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual([closed.restoredCount, ...closeFacts(closed)], [1, false, true, true]);
    assert.deepEqual(Object.values(world.ore()), [1, 1]);
  });

  it('leaves no key of an earlier recovered journal when a close is interrupted in turn', async () => {
    const world = await cutTake();
    once(world.manager, 'completeRun', drop('the archive was lost'));
    await quiet(() => world.cancel(USERS.gm));
    await world.reconcile();
    const interrupted = structuredClone(world.hostRun().executionJournal);
    await world.cancel(USERS.gm);
    assert.deepEqual(world.historyRun().recoveredExecutionJournal, interrupted);
  });

  it('re-creates a stack the take emptied, with its component identity', async () => {
    const world = groupCraftWorld({ ore: 2, group: { ...STAGED, setAside: false } });
    await world.start({});
    once(world.manager, 'markStepStarted', drop('the stage start was lost'));
    await quiet(() => world.contribute(world.ana, 'stage:a', USERS.p2));
    await world.reconcile();
    assert.equal(world.starter.items.length, 0);
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual([closed.refunded, world.ore()], [true, { 'smith-made-0-0': 2 }]);
    assert.equal(world.starter.created[0].flags.fabricate.fabricate.roles.forge.componentId, 'ore');
  });

  it('returns nothing once a stage roll is recorded', async () => {
    const world = groupCraftWorld({
      group: { ...STAGED, setAside: false },
      skills: { starter: 10, ana: 10 },
    });
    await world.start({});
    await world.contribute(world.ana, 'stage:a', USERS.p2);
    once(world.manager, 'completeRun', drop('the archive was lost'));
    await quiet(() => world.cancel());
    await world.reconcile();
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual(
      [closed.success, closed.refunded, world.ore()],
      [true, false, { 'smith-ore': 3 }]
    );
  });

  it('answers materials-return-failed and archives nothing when the return is undone', async () => {
    const world = groupCraftWorld({ ore: 2, group: { ...STAGED, setAside: false } });
    await world.start({});
    once(world.manager, 'markStepStarted', drop('the stage start was lost'));
    await quiet(() => world.contribute(world.ana, 'stage:a', USERS.p2));
    await world.reconcile();
    once(world.starter, 'createEmbeddedDocuments', drop('the item was refused'));
    const refused = await quiet(() => world.cancel(USERS.gm));
    assert.equal(refused.reason, 'materials-return-failed');
    assert.deepEqual([world.hostRun().status, world.starter.items.length], ['inProgress', 0]);
    assert.deepEqual(
      [world.hostRun().executionJournal ?? null, !!world.hostRun().recoveredExecutionJournal],
      [null, true]
    );
    assert.equal((await world.cancel()).reason, 'check-recovering', 'a moved journal still waits');
    assert.equal(
      (await world.contribute(world.ana, 'stage:a', USERS.p2)).reason,
      'check-recovering'
    );
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual([closed.refunded, Object.values(world.ore())], [true, [2]]);
  });
});

/**
 * A failing one-roll craft that owes its materials back, stopped at the write whose journal
 * holds `phase`.
 */
async function cutFailedCraft(phase, faults = {}) {
  const world = coinWorld(
    { group: { help: { min: 0 } }, skills: { starter: -30 }, consumeOnFail: false },
    faults
  );
  await world.start({ asked: [world.ana.uuid] });
  assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 3 }, 15], 'set aside');
  const point = reloadPoint(world, (journal) => journalPhases(journal).includes(phase));
  await quiet(() => world.contribute(world.starter, 'final', USERS.p1));
  assert.equal(point.reached(), true);
  point.reload();
  return world;
}

describe('a GM closing a failed craft that owes its materials back', () => {
  it('returns them, and the coin, when the craft had not begun to', async () => {
    const world = await cutFailedCraft('refundStageConsumption:planned');
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual(closeFacts(closed), [true, false, false]);
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 5 }, 20]);
  });

  it('returns nothing and says so when the craft had begun to', async () => {
    const world = await cutFailedCraft('refundStageConsumption:applying');
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual(closeFacts(closed), [false, true, true]);
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 3 }, 15]);
  });

  it('returns nothing more when the craft had returned them', async () => {
    const world = await cutFailedCraft('awardResults:applied');
    const closed = await world.cancel(USERS.gm);
    const archived = world.historyRun();
    assert.deepEqual([archived.status, archived.groupCheck.status], ['failed', 'finished']);
    assert.deepEqual(closeFacts(closed), [true, false, false]);
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 5 }, 20]);
  });

  it('says so when the craft could not refund the coin', async () => {
    const world = await cutFailedCraft('awardResults:applied', { refundFails: true });
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual(closeFacts(closed), [false, true, false]);
    assert.deepEqual([world.ore(), world.wallet], [{ 'smith-ore': 5 }, 15]);
  });
});

describe('a GM closing an interrupted craft', () => {
  it('closes a craft whose result write was applying as cancelled and uncertain', async () => {
    const world = groupCraftWorld({ group: ONE_ROLL_OFF, skills: { starter: 10 } });
    await world.start({ asked: [world.ana.uuid] });
    once(world.starter, 'createEmbeddedDocuments', drop('the result was lost'));
    await quiet(() => world.contribute(world.starter, 'final', USERS.p1));
    await world.reconcile();
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual(
      [closed.cancelled, closed.refunded, closed.detail.uncertain],
      [true, false, true]
    );
    assert.deepEqual(
      [world.blades(), world.ore(), world.historyRun().status],
      [0, { 'smith-ore': 3 }, 'cancelled']
    );
  });

  it('closes a craft stopped before any result as cancelled, returning nothing', async () => {
    const world = groupCraftWorld({ group: ONE_ROLL_OFF, skills: { starter: 10 } });
    await world.start({ asked: [world.ana.uuid] });
    const point = reloadPoint(
      world,
      (journal) => journal.intent?.trigger === 'manual' && journal.status === 'planned'
    );
    await world.contribute(world.starter, 'final', USERS.p1);
    point.reload();
    assert.equal(journalPhases(world.hostRun().executionJournal)[0], 'awardResults:planned');
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual(
      [closed.cancelled, closed.refunded, closed.detail.uncertain],
      [true, false, false]
    );
    assert.deepEqual(
      [world.blades(), world.ore(), world.historyRun().status],
      [0, { 'smith-ore': 3 }, 'cancelled']
    );
  });
});
