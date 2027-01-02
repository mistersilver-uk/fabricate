/**
 * Each end state a GM reload can leave a crafting group check in (`data-models/spec.md` § Group
 * Check Recovery), stopped there, reconciled as the recovery screen does, and resumed.
 *
 * Each fault is an actor write of the host run, which `groupCraftWorld` stores as Foundry does,
 * deep-merged. `foundryAuthorityFixture` models the claim ledger's Journal Entry documents
 * instead, so it would add nothing here: a reconcile reaches the runs through the same
 * `reconstructExecutions` seam that the world's replicated ledger installs.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { normalizeOpenGroupCheck } from '../../src/systems/groupCheck/openCheck.js';

import { groupCraftWorld, USERS } from './groupCraftWorld.js';
import { journalPhases, once, quiet } from './groupFaults.js';

const STAGED = { rollShape: 'stages', stages: [{ id: 'a' }, { id: 'b' }] };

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

describe('a reload after the craft made its result, before the archive', () => {
  for (const setAside of [true, false]) {
    it(`closes as finished with the craft's own status, returning nothing (setAside ${setAside})`, async () => {
      const world = groupCraftWorld({
        group: { help: { min: 0 }, setAside },
        skills: { starter: 10 },
      });
      await world.start({ asked: [world.ana.uuid] });
      once(world.manager, 'completeRun', () => {
        throw new Error('the GM reloaded');
      });
      const cut = await quiet(() => world.contribute(world.starter, 'final', USERS.p1));
      assert.equal(cut.success, false);
      await world.reconcile();
      assert.deepEqual(journalPhases(world.hostRun().executionJournal).slice(0, 2), [
        'awardResults:applied',
        'finalizeCraftingStage:applying',
      ]);
      assert.equal((await world.finish()).reason, 'check-recovering');
      const closed = await world.cancel(USERS.gm);
      assert.deepEqual(
        [closed.success, closed.detail.finished, closed.refunded],
        [true, true, false]
      );
      assert.deepEqual([world.blades(), world.ore()], [1, { 'smith-ore': 3 }]);
      const archived = world.historyRun();
      assert.deepEqual([archived.status, archived.groupCheck.status], ['succeeded', 'finished']);
      assert.equal((await world.finish(USERS.gm)).reason, 'check-closed');
      assert.equal(world.blades(), 1, 'nothing more is crafted');
    });
  }
});
