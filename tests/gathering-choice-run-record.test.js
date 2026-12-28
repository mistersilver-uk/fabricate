/**
 * A gathering run that owes an award choice, as GatheringRunManager stores it (#3875): its choice
 * fields and settle journal kept by every read and write, never evicted by the history limit,
 * forfeited and kept once by a deletion's clean-up, never reopened by a stale write, and its
 * interrupted settle reconstructed as crafting's is.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';

class FakeActor {
  id = 'gatherer';
  uuid = 'Actor.gatherer';
  flags = {};

  getFlag(namespace, key) {
    return this.flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this.flags[namespace] ??= {};
    this.flags[namespace][key] = structuredClone(value);
    return this;
  }
}

const ref = (taskId = 'task', extra = {}) => ({
  craftingSystemId: 'system-1',
  environmentId: 'env-1',
  taskId,
  ...extra,
});

const OWED = Object.freeze({
  choiceId: 'choice',
  resultGroupId: 'win',
  awardStrategy: 'anyOne',
  count: 1,
  alternatives: [
    { id: 'm-gem', componentId: 'comp-gem', quantity: 2 },
    { id: 'm-salt', componentId: 'comp-salt', quantity: 3 },
  ],
});
const DRAWN = Object.freeze({
  choiceId: 'roll',
  chooser: 'rolled',
  awardStrategy: 'anyOne',
  count: 1,
  selections: [{ alternativeId: 'm-gem', roll: { formula: '1', total: 1 } }],
});

let clock = 1000;
function manager(actor) {
  let id = 0;
  return new GatheringRunManager({
    randomID: () => `run-${++id}`,
    nowWorldTime: () => clock,
    getUserId: () => 'user-1',
    getActors: () => [actor],
  });
}

const owing = (id, completedAtWorldTime) => ({
  id,
  ...ref(),
  status: 'succeeded',
  completedAtWorldTime,
  pendingAwardChoices: [structuredClone(OWED)],
});
const plain = (index) => ({
  id: `plain-${String(index).padStart(2, '0')}`,
  ...ref(),
  status: 'succeeded',
  completedAtWorldTime: 100 + index,
});

function stored(history) {
  const actor = new FakeActor();
  actor.flags.fabricate = { gatheringRuns: { active: {}, history } };
  return actor;
}

const historyIds = (actor) =>
  manager(actor)
    .getRunHistory(actor)
    .map((run) => run.id);

describe('a gathering run that owes an award choice', () => {
  it('keeps its choice fields and its settle journal through a write and a fresh read', async () => {
    const actor = new FakeActor();
    const runs = manager(actor);
    const terminal = { pendingAwardChoices: [OWED], groupAwards: [DRAWN] };
    const run = await runs.createTerminalRun(
      actor,
      ref('task', { lifecycleVersion: 1 }),
      'succeeded',
      terminal
    );
    const before = structuredClone(run.executionJournal ?? null);
    const plan = {
      operationId: 'op-pick',
      requestId: 'request-pick',
      baseRunRevision: run.runRevision,
      intent: { choiceId: 'choice', stepIndex: 0 },
      effects: [{ effectId: 'award-choice', kind: 'awardChoice', planned: null }],
    };
    await runs.updateExecutionJournal(
      actor,
      run.id,
      { type: 'plan', plan },
      { expectedRevision: run.runRevision, journal: 'awardChoiceJournal' }
    );
    const reread = manager(actor).getRun(actor, run.id);
    assert.deepEqual(reread.pendingAwardChoices, [OWED]);
    assert.deepEqual(reread.groupAwards, [DRAWN]);
    assert.equal(reread.awardChoiceJournal?.operationId, 'op-pick');
    assert.deepEqual(reread.executionJournal ?? null, before, 'the attempt journal is untouched');
  });

  it('is never evicted by the history limit, on a read or either terminal write', async () => {
    const history = [owing('owed', 1), ...Array.from({ length: 50 }, (_, index) => plain(index))];
    const read = stored(structuredClone(history));
    const ids = historyIds(read);
    assert.equal(ids.length, 51);
    assert.ok(ids.includes('owed'), 'kept on a read');
    assert.equal(ids.includes('plain-00'), true, 'the limit counts only the other runs');

    const created = stored(structuredClone(history));
    await manager(created).createTerminalRun(created, ref('fresh'), 'succeeded', {});
    const afterCreate = historyIds(created);
    assert.ok(afterCreate.includes('owed'), 'kept by a terminal run');
    assert.equal(afterCreate.includes('plain-00'), false, 'the oldest other run is dropped');

    const completed = stored(structuredClone(history));
    const runs = manager(completed);
    const active = await runs.createRun(completed, ref('active'));
    await runs.completeRun(completed, active, 'succeeded', {});
    const afterComplete = historyIds(completed);
    assert.ok(afterComplete.includes('owed'), 'kept by a completion');
    assert.equal(afterComplete.includes('plain-00'), false);
  });

  for (const [label, remove] of [
    ['task', (runs) => runs.removeRunsForTask('task')],
    ['place', (runs) => runs.removeRunsForEnvironment('env-1')],
    ['system', (runs) => runs.removeRunsForSystem('system-1')],
  ]) {
    it(`is forfeited and kept once when its ${label} is deleted`, async () => {
      const actor = stored([owing('owed', 2), plain(1)]);
      clock = 2000;
      await remove(manager(actor));
      const [kept, ...rest] = manager(actor).getRunHistory(actor);
      assert.deepEqual(rest, [], 'a run that owes nothing is removed');
      assert.equal(kept.id, 'owed');
      assert.deepEqual(
        [kept.pendingAwardChoices[0].outcome, kept.pendingAwardChoices[0].settledAt],
        ['forfeited', 2000]
      );
      assert.deepEqual(kept.groupAwards.at(-1).selections, [], 'nothing is picked');
      await remove(manager(actor));
      assert.deepEqual(historyIds(actor), [], 'the next clean-up removes it');
    });
  }

  it('moves its revision when a deletion forfeits it, so a settle that read it before is stale', async () => {
    const current = { ...owing('owed', 2), lifecycleVersion: 1, runRevision: 3 };
    const actor = stored([current]);
    assert.equal(manager(actor).getRun(actor, 'owed').runRevision, 3);
    await manager(actor).removeRunsForTask('task');
    assert.equal(manager(actor).getRun(actor, 'owed').runRevision, 4);
    await assert.rejects(
      manager(actor).settleAwardChoice(actor, 'owed', {}, { expectedRevision: 3 }),
      { code: 'STALE_RUN_REVISION' }
    );
  });

  it('is not offered again by a stale write after another client settled it', async () => {
    const actor = stored([owing('owed', 2)]);
    const stale = manager(actor);
    assert.equal(stale.getRun(actor, 'owed').pendingAwardChoices[0].settledAt, undefined);
    const settled = structuredClone(actor.flags.fabricate.gatheringRuns);
    Object.assign(settled.history[0].pendingAwardChoices[0], {
      picks: ['m-gem'],
      settledAt: 1500,
      outcome: 'awarded',
    });
    actor.flags.fabricate.gatheringRuns = settled;
    await stale.createTerminalRun(actor, ref('fresh'), 'succeeded', {});
    const owed = manager(actor).getRun(actor, 'owed').pendingAwardChoices[0];
    assert.equal(owed.settledAt, 1500, 'the settle survives the stale copy');
  });
});

describe("a gathering run's interrupted settle, after a reload", () => {
  async function plannedSettle(phases) {
    const actor = new FakeActor();
    const runs = manager(actor);
    const run = await runs.createTerminalRun(
      actor,
      ref('task', { lifecycleVersion: 1 }),
      'succeeded',
      { pendingAwardChoices: [OWED] }
    );
    const effects = phases.map((phase, index) => ({
      effectId: `effect-${index}`,
      kind: 'awardChoice',
      planned: null,
      phase,
      ...(phase === 'applied' && { receipt: { applied: true } }),
    }));
    const flag = actor.flags.fabricate.gatheringRuns;
    flag.history[0].awardChoiceJournal = {
      operationId: 'op-pick',
      requestId: 'request-pick',
      baseRunRevision: run.runRevision,
      status: 'planned',
      intent: { choiceId: 'choice', stepIndex: 0 },
      effects,
    };
    return actor;
  }

  for (const [label, phases, expected] of [
    ['applying', ['applied', 'applying'], 'recoveryRequired'],
    ['applied, then stopped', ['applied', 'planned'], 'recoveryRequired'],
    ['nothing applied', ['planned', 'planned'], null],
  ]) {
    it(`is reconstructed as crafting's is: ${label}`, async () => {
      const actor = await plannedSettle(phases);
      const result = await manager(actor).reconstructVersionedExecutions({ orphaned: true });
      assert.equal(result.reconstructed, 1);
      const run = manager(actor).getRunHistory(actor)[0];
      assert.equal(run.awardChoiceJournal?.status ?? null, expected);
      assert.equal(run.pendingAwardChoices[0].settledAt, undefined, 'the choice is still owed');
    });
  }
});
