/**
 * Each end state a GM reload can leave a crafting group check in (`data-models/spec.md` § Group
 * Check Recovery), stopped there, reconciled as the recovery screen does, and resumed.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  normalizeOpenGroupCheck,
  openGroupCheckStatus,
} from '../../src/systems/groupCheck/openCheck.js';

import { groupCraftWorld, USERS } from './groupCraftWorld.js';

const STAGED = { rollShape: 'stages', stages: [{ id: 'a' }, { id: 'b' }] };

/** `fn` once in place of `object[method]`, then the method as it was. */
function once(object, method, fn) {
  const real = object[method];
  object[method] = async (...args) => {
    object[method] = real;
    return fn(...args);
  };
}

describe('a reload during the take', () => {
  it('refuses rolls with check-recovering until a GM closes the check, returning nothing untaken', async () => {
    const world = groupCraftWorld({
      group: { ...STAGED, setAside: false },
      skills: { starter: 10, ana: 10 },
    });
    await world.start({});
    once(world.starter.items[0], 'update', () => {
      throw new Error('the connection dropped');
    });
    const cut = await world.contribute(world.ana, 'stage:a', USERS.p2);
    assert.equal(cut.recoveryRequired, true);
    assert.equal((await world.reconcile()).success, true);
    assert.equal(world.hostRun().executionJournal.status, 'recoveryRequired');
    const roll = await world.contribute(world.starter, 'stage:b', USERS.p1);
    assert.equal(roll.reason, 'check-recovering');
    assert.equal((await world.cancel()).reason, 'check-recovering', 'only a GM closes it');
    const closed = await world.cancel(USERS.gm);
    assert.equal(closed.success, true, closed.reason);
    assert.deepEqual([world.ore(), world.hostRun().status], [{ 'smith-ore': 5 }, 'cancelled']);
    assert.equal(world.historyRun().groupCheck.status, 'cancelled');
    const next = await world.start({});
    assert.equal(next.success, true, 'the next command runs: nothing needs recovery');
  });
});

describe('a reload after the completing roll is recorded, before the craft', () => {
  it('leaves the check open and complete, and finish crafts once', async () => {
    const world = groupCraftWorld({ group: { help: { min: 0 } }, skills: { starter: 10 } });
    await world.start({ asked: [world.ana.uuid] });
    once(world.engine, 'describeVersionedStageCheck', () => {
      throw new Error('the GM reloaded');
    });
    const cut = await world.contribute(world.starter, 'final', USERS.p1);
    assert.equal(cut.success, false);
    await world.reconcile();
    const check = normalizeOpenGroupCheck(world.record());
    assert.deepEqual([check.status, check.contributions.length], ['open', 1]);
    assert.equal(world.hostRun().executionJournal.status, 'committed');
    const finished = await world.finish();
    assert.deepEqual([finished.success, world.blades()], [true, 1]);
    assert.equal((await world.finish(USERS.gm)).reason, 'check-closed');
    assert.equal(world.blades(), 1, 'the craft is applied once');
  });
});

describe('a reload after the craft', () => {
  it('finds the run archived and the check finished, and crafts nothing more', async () => {
    const world = groupCraftWorld({ group: { help: { min: 0 } }, skills: { starter: 10 } });
    await world.start({ asked: [world.ana.uuid] });
    await world.contribute(world.starter, 'final', USERS.p1);
    await world.reconcile();
    const archived = world.historyRun();
    assert.equal(archived.groupCheck.status, 'finished');
    // A record the archive write left open still reads finished, because its run is not active.
    const stillOpen = { ...archived.groupCheck, status: 'open', closedAt: null, closeReason: null };
    assert.equal(openGroupCheckStatus(stillOpen, { runActive: false }), 'finished');
    assert.equal((await world.finish(USERS.gm)).reason, 'check-closed');
    assert.equal(world.blades(), 1);
  });
});
