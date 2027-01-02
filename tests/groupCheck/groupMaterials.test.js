/**
 * What a crafting group check takes and returns, through the real Journal command service and
 * engine (`data-models/spec.md` § Group Check Materials). The recipe spends two ore.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { groupCraftWorld, USERS } from './groupCraftWorld.js';
import { coinWorld, once, quiet } from './groupFaults.js';

const STAGED = { rollShape: 'stages', stages: [{ id: 'a' }, { id: 'b' }] };
const SPENT = 2;

/** The one ore stack's quantity on `actor`, or null when it is gone. */
const stackOf = (world, actor = world.starter) => world.ore(actor)[`${actor.id}-ore`] ?? null;

describe('materials with setAside off', () => {
  for (const [shape, group, key] of [
    ['one-roll', { help: { min: 0 } }, 'final'],
    ['staged', STAGED, 'stage:a'],
  ]) {
    it(`refuses the ${shape} roll that would take them when stock is short`, async () => {
      const world = groupCraftWorld({ ore: SPENT - 1, group: { ...group, setAside: false } });
      assert.equal((await world.start({ asked: [world.ana.uuid] })).success, true);
      assert.equal(world.record().materialsTaken, false);
      const replies = world.replies.length;
      const actor = key === 'final' ? world.starter : world.ana;
      const reply = await world.contribute(actor, key, key === 'final' ? USERS.p1 : USERS.p2);
      assert.equal(reply.reason, 'materials-unavailable');
      assert.equal(world.replies.length, replies + 1, 'no roll is prepared');
      assert.deepEqual([stackOf(world), world.record().contributions], [SPENT - 1, []]);
    });
  }

  it('takes them once, at the first Group Stage roll', async () => {
    const world = groupCraftWorld({
      ore: 5,
      group: { ...STAGED, setAside: false },
      skills: { starter: 10, ana: 10 },
    });
    await world.start({});
    assert.equal(stackOf(world), 5);
    await world.contribute(world.ana, 'stage:a', USERS.p2);
    assert.deepEqual([stackOf(world), world.record().materialsTaken], [5 - SPENT, true]);
    await world.contribute(world.starter, 'stage:b', USERS.p1);
    assert.deepEqual([stackOf(world), world.blades()], [5 - SPENT, 1]);
  });

  it('takes them at the final roll, before it is recorded, so a refused craft is no re-roll', async () => {
    const world = groupCraftWorld({
      ore: 5,
      group: { help: { min: 0 }, setAside: false },
      skills: { starter: 10 },
    });
    await world.start({ asked: [world.ana.uuid] });
    assert.equal(stackOf(world), 5);
    once(world.engine, 'executeVersionedStage', async () => ({ success: false }));
    const rolled = await world.contribute(world.starter, 'final', USERS.p1);
    assert.equal(rolled.detail.finished, false);
    assert.deepEqual([stackOf(world), world.record().materialsTaken], [5 - SPENT, true]);
    const cancelled = await world.cancel();
    assert.deepEqual([cancelled.refunded, stackOf(world)], [false, 5 - SPENT], 'nothing returns');
  });

  it('lets a finish crafted from them take nothing more', async () => {
    const world = groupCraftWorld({
      ore: 5,
      group: { help: { min: 0 }, setAside: false },
      skills: { starter: 10 },
    });
    await world.start({ asked: [world.ana.uuid] });
    once(world.engine, 'executeVersionedStage', async () => ({ success: false }));
    await world.contribute(world.starter, 'final', USERS.p1);
    const finished = await world.finish();
    assert.deepEqual([finished.success, stackOf(world), world.blades()], [true, 5 - SPENT, 1]);
  });

  for (const consumeOnFail of [true, false]) {
    it(`lets a failed one-roll finish follow consumeIngredientsOnFail ${consumeOnFail}`, async () => {
      const world = groupCraftWorld({
        ore: 5,
        consumeOnFail,
        group: { help: { min: 0 }, setAside: false },
        skills: { starter: -20 },
      });
      await world.start({ asked: [world.ana.uuid] });
      await world.contribute(world.starter, 'final', USERS.p1);
      assert.deepEqual(
        [world.historyRun().status, stackOf(world)],
        ['failed', consumeOnFail ? 5 - SPENT : 5]
      );
    });
  }
});

describe('a cancel', () => {
  for (const refundOnPlayerCancel of [true, false]) {
    for (const consumeOnFail of [true, false]) {
      const label = `refundOnPlayerCancel ${refundOnPlayerCancel}, consumeOnFail ${consumeOnFail}`;
      const options = { ore: 5, refundOnPlayerCancel, consumeOnFail, group: STAGED };

      it(`returns everything before any stage roll (${label})`, async () => {
        const world = groupCraftWorld(options);
        await world.start({});
        assert.equal(stackOf(world), 5 - SPENT);
        const reply = await world.cancel();
        assert.deepEqual([reply.success, reply.refunded, stackOf(world)], [true, true, 5]);
        assert.equal(world.historyRun().groupCheck.status, 'cancelled');
      });

      it(`forfeits everything after a stage roll (${label})`, async () => {
        const world = groupCraftWorld(options);
        await world.start({});
        await world.contribute(world.ana, 'stage:a', USERS.p2);
        const reply = await world.cancel();
        assert.deepEqual([reply.success, reply.refunded, stackOf(world)], [true, false, 5 - SPENT]);
        assert.equal(world.historyRun().groupCheck.closeReason, 'cancelled');
      });
    }
  }

  it('adds to the stack as it stands now, never writing a remembered quantity', async () => {
    const world = groupCraftWorld({ ore: 5, group: { help: { min: 0 } } });
    await world.start({ asked: [world.ana.uuid] });
    const stack = world.starter.items[0];
    stack.system.quantity += 4;
    await world.cancel();
    assert.deepEqual(world.ore(), { 'smith-ore': 5 - SPENT + 4 + SPENT });
    assert.deepEqual(world.starter.created, []);
  });

  it('re-creates a stack the take emptied, with its quantity and component identity', async () => {
    const world = groupCraftWorld({ ore: SPENT, group: { help: { min: 0 } } });
    await world.start({ asked: [world.ana.uuid] });
    assert.equal(stackOf(world), null, 'the take emptied the stack');
    await world.cancel();
    const [made] = world.starter.items;
    assert.deepEqual([world.starter.items.length, made.system.quantity], [1, SPENT]);
    assert.match(JSON.stringify(made.flags), /forge/);
    assert.match(JSON.stringify(made.flags), /"ore"/);
  });

  for (const gone of ['deleted', 'not an Actor']) {
    it(`credits no one when the source actor is ${gone}, and logs it`, async () => {
      const world = groupCraftWorld({ ore: 5, group: { help: { min: 0 } } });
      const stack = world.starter.items.pop();
      Object.assign(stack, {
        parent: world.ben,
        id: 'ben-ore',
        uuid: `${world.ben.uuid}.Item.ben-ore`,
      });
      world.ben.items.push(stack);
      const reply = await world.start(
        { asked: [world.ana.uuid] },
        { user: USERS.gm, payload: { sourceActorUuids: [world.ben.uuid] } }
      );
      assert.equal(reply.success, true, reply.reason);
      assert.equal(world.ore(world.ben)['ben-ore'], 5 - SPENT);
      if (gone === 'deleted') world.actors.splice(world.actors.indexOf(world.ben), 1);
      else world.ben.documentName = 'Item';
      const errors = [];
      const error = console.error;
      console.error = (...args) => {
        errors.push(args.join(' '));
      };
      let cancelled;
      try {
        cancelled = await world.cancel(USERS.gm);
      } finally {
        console.error = error;
      }
      assert.deepEqual([cancelled.success, cancelled.refunded], [true, false]);
      assert.deepEqual([world.starter.items, world.starter.created], [[], []]);
      assert.ok(
        errors.some((line) => line.includes(world.ben.uuid)),
        'the lost return is logged'
      );
    });
  }
});

describe('a cancel that cannot return everything', () => {
  it('undoes every return when a later source write fails, and archives nothing', async () => {
    const world = groupCraftWorld({ ore: 1, group: { help: { min: 0 } } });
    await world.ben.createEmbeddedDocuments('Item', [
      { name: 'ore', flags: { fabricate: { componentId: 'ore' } }, system: { quantity: 1 } },
    ]);
    const sources = [world.starter.uuid, world.ben.uuid];
    const reply = await world.start(
      { asked: [world.ana.uuid] },
      { payload: { sourceActorUuids: sources }, user: USERS.gm }
    );
    assert.equal(reply.success, true, reply.reason);
    assert.deepEqual([world.starter.items.length, world.ben.items.length], [0, 0]);
    let writes = 0;
    for (const actor of [world.starter, world.ben]) {
      const create = actor.createEmbeddedDocuments;
      actor.createEmbeddedDocuments = async (...args) => {
        if (++writes === 2) throw new Error('the second return was refused');
        return create(...args);
      };
    }
    const refused = await quiet(() => world.cancel(USERS.gm));
    assert.equal(refused.reason, 'materials-return-failed');
    assert.deepEqual([world.starter.items.length, world.ben.items.length], [0, 0], 'undone');
    assert.deepEqual([world.hostRun().status, world.record().status], ['inProgress', 'open']);
  });

  it('reports a coin refund that fails as a partial refund', async () => {
    const world = coinWorld({ group: { help: { min: 0 } } }, { refundFails: true });
    await world.start({ asked: [world.ana.uuid] });
    const reply = await world.cancel();
    assert.deepEqual([reply.success, reply.refunded, reply.partialRefund], [true, false, true]);
    assert.deepEqual([stackOf(world), world.wallet], [5, 15]);
  });

  it('refuses a player cancel of a damaged check, which a GM still closes', async () => {
    const world = groupCraftWorld({ group: { help: { min: 0 } } });
    await world.start({ asked: [world.ana.uuid] });
    const run = world.hostRun();
    await world.manager.updateRun(
      world.starter,
      { ...run, groupCheck: { ...run.groupCheck, version: 99 } },
      { expectedRevision: run.runRevision }
    );
    assert.equal((await world.cancel()).reason, 'check-damaged');
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual([closed.success, stackOf(world)], [true, 5]);
  });
});

describe('the coin a check spent', () => {
  it('is refunded by a cancel before any roll', async () => {
    const world = coinWorld({ group: { help: { min: 0 } } });
    await world.start({ asked: [world.ana.uuid] });
    assert.equal(world.wallet, 15);
    const reply = await world.cancel();
    assert.deepEqual([reply.refunded, stackOf(world), world.wallet], [true, 5, 20]);
  });

  it('is refunded once when the archive fails and a GM closes the check again', async () => {
    const world = coinWorld({ group: { help: { min: 0 } } });
    await world.start({ asked: [world.ana.uuid] });
    once(world.manager, 'completeRun', () => {
      throw new Error('the archive was lost');
    });
    await quiet(() => world.cancel());
    await world.reconcile();
    assert.deepEqual([stackOf(world), world.wallet, world.hostRun().status], [5, 20, 'inProgress']);
    assert.equal((await world.cancel()).reason, 'check-recovering');
    const closed = await world.cancel(USERS.gm);
    assert.deepEqual([closed.success, closed.refunded], [true, true]);
    assert.deepEqual([stackOf(world), world.wallet, world.hostRun().status], [5, 20, 'cancelled']);
  });

  it('is spent once by a one-roll check with setAside off, at the final roll', async () => {
    const world = coinWorld({
      group: { help: { min: 0 }, setAside: false },
      skills: { starter: 10 },
    });
    await world.start({ asked: [world.ana.uuid] });
    assert.equal(world.wallet, 20);
    await world.contribute(world.starter, 'final', USERS.p1);
    assert.deepEqual([world.wallet, stackOf(world), world.blades()], [15, 5 - SPENT, 1]);
  });
});

describe('a failed one-roll finish', () => {
  for (const consumeOnFail of [true, false]) {
    it(`follows consumeIngredientsOnFail ${consumeOnFail}`, async () => {
      const world = groupCraftWorld({
        ore: 5,
        consumeOnFail,
        group: { help: { min: 0 } },
        skills: { starter: -20 },
      });
      await world.start({ asked: [world.ana.uuid] });
      await world.contribute(world.starter, 'final', USERS.p1);
      assert.equal(world.historyRun().status, 'failed');
      assert.equal(stackOf(world), consumeOnFail ? 5 - SPENT : 5);
      assert.deepEqual(world.starter.created, [], 'a return adds to the stack');
    });
  }

  it('needs recovery when its return lands but is not acknowledged', async () => {
    const world = groupCraftWorld({
      ore: 5,
      consumeOnFail: false,
      group: { help: { min: 0 } },
      skills: { starter: -20 },
    });
    await world.start({ asked: [world.ana.uuid] });
    const [stack] = world.starter.items;
    once(stack, 'update', async (real, patch) => {
      await real.call(stack, patch);
      throw new Error('the return landed, but its answer was lost');
    });
    const rolled = await quiet(() => world.contribute(world.starter, 'final', USERS.p1));
    assert.equal(rolled.recoveryRequired, true);
    assert.deepEqual([world.hostRun().status, stackOf(world)], ['inProgress', 5]);
    assert.equal(world.hostRun().executionJournal.status, 'recoveryRequired');
  });

  it('forfeits a staged check whatever consumeIngredientsOnFail says', async () => {
    const world = groupCraftWorld({
      ore: 5,
      consumeOnFail: false,
      group: STAGED,
      skills: { starter: -20, ana: -20 },
    });
    await world.start({});
    await world.contribute(world.ana, 'stage:a', USERS.p2);
    await world.contribute(world.starter, 'stage:b', USERS.p1);
    assert.deepEqual([world.historyRun().status, stackOf(world)], ['failed', 5 - SPENT]);
  });
});
