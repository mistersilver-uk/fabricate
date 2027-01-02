/**
 * What a crafting group check takes and returns, through the real Journal command service and
 * engine (`data-models/spec.md` § Group Check Materials). The recipe spends two ore.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { groupCraftWorld, USERS } from './groupCraftWorld.js';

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

  it('lets a one-roll finish take them itself', async () => {
    const world = groupCraftWorld({
      ore: 5,
      group: { help: { min: 0 }, setAside: false },
      skills: { starter: 10 },
    });
    await world.start({ asked: [world.ana.uuid] });
    assert.equal(stackOf(world), 5);
    await world.contribute(world.starter, 'final', USERS.p1);
    assert.deepEqual([stackOf(world), world.blades()], [5 - SPENT, 1]);
  });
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

  it('credits no one when the source actor is gone, and logs it', async () => {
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
    world.actors.splice(world.actors.indexOf(world.ben), 1);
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
