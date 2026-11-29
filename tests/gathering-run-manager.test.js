import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GATHERING_RUN_HISTORY_LIMIT,
  GatheringRunManager,
  GatheringRunManagerError
} from '../src/systems/GatheringRunManager.js';
import { deletedKey, forEachDeletionForm, recordWrite } from './helpers/forcedDeletion.js';

class FakeActor {
  constructor(name = 'Gatherer') {
    this.id = name.toLowerCase().replace(/\s+/g, '-');
    this.uuid = `Actor.${this.id}`;
    this.flags = {};
    this.setFlagCalls = [];
  }

  getFlag(namespace, key) {
    return this.flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    recordWrite(this.setFlagCalls, value, { namespace, key, value });
    this.flags[namespace] = this.flags[namespace] || {};
    this.flags[namespace][key] = mergeObjects(this.flags[namespace][key], value);
    return this;
  }
}

class RejectingActor extends FakeActor {
  async setFlag(namespace, key, value) {
    this.setFlagCalls.push({ namespace, key, value });
    throw new Error('setFlag failed');
  }
}

function manager(options = {}) {
  let id = 0;
  return new GatheringRunManager({
    randomID: () => `run-${++id}`,
    nowWorldTime: () => 1000,
    getUserId: () => 'user-1',
    getActors: () => [],
    ...options
  });
}

function runData(overrides = {}) {
  return {
    craftingSystemId: 'system-1',
    environmentId: 'env-1',
    taskId: 'task-1',
    ...overrides
  };
}

test('pending and settlement writes require Actor acknowledgment without phantom cache state', async () => {
  const actor = new FakeActor();
  actor.setFlag = async function(namespace, key, value) {
    if (this.refuse) return undefined;
    this.flags[namespace] ??= {};
    this.flags[namespace][key] = structuredClone(value);
    return this;
  };
  const runs = manager();
  const active = await runs.createRun(actor, runData());
  actor.refuse = true;
  await assert.rejects(runs.completeRun(actor, active, 'succeeded', { historySettlement: { awards: 'pending' } }));
  for (const current of [runs, manager()]) {
    assert.equal(current.getActiveRuns(actor).length, 1);
    assert.equal(current.getRunHistory(actor).length, 0);
  }
  actor.refuse = false;
  await runs.completeRun(actor, active, 'succeeded', { historySettlement: { awards: 'pending' } });
  actor.refuse = true;
  await assert.rejects(runs.settleHistory(actor, active.id, { createdResults: [], historySettlement: { awards: 'complete' } }));
  for (const current of [runs, manager()]) assert.equal(current.getRunHistory(actor)[0].historySettlement.awards, 'pending');
});

test('an unrelated stale manager write preserves settled same-ID history and another new run', async () => {
  const actor = new FakeActor();
  actor.setFlag = async function(namespace, key, value) { this.flags[namespace] ??= {}; this.flags[namespace][key] = structuredClone(value); return this; };
  const first = manager();
  const other = manager({ randomID: () => 'other-run' });
  const pending = await first.createTerminalRun(actor, runData(), 'succeeded', { historySettlement: { awards: 'pending' } });
  first.getRunHistory(actor);
  const receipt = { actorUuid: actor.uuid, itemUuid: `${actor.uuid}.Item.award`, quantity: 2, resultRowId: 'ore-row', sourceItemUuid: 'Item.ore' };
  await other.settleHistory(actor, pending.id, { createdResults: [receipt], historySettlement: { awards: 'complete' } });
  await other.createTerminalRun(actor, runData({ taskId: 'other-task' }));
  await first.createRun(actor, runData({ taskId: 'unrelated' }));
  const history = manager().getRunHistory(actor);
  assert.equal(history.length, 2);
  assert.deepEqual(history.find((run) => run.id === pending.id).createdResults.map((row) => row.quantity), [2]);
  const repeated = await first.settleHistory(actor, pending.id, { createdResults: [], historySettlement: { awards: 'complete' } });
  assert.equal(repeated.createdResults[0].resultRowId, 'ore-row');
});

test('GatheringRunManager writes canonical gatheringRuns flag path only', async () => {
  const actor = new FakeActor();
  const runs = manager();

  await runs.createRun(actor, runData());

  assert.ok(actor.flags.fabricate.gatheringRuns);
  assert.equal(actor.flags.fabricate.fabricate, undefined);
  assert.deepEqual(
    actor.setFlagCalls.map(call => [call.namespace, call.key]),
    [['fabricate', 'gatheringRuns']]
  );
});

test('GatheringRunManager reconstructs applying versioned journals only within one authority scope', async () => {
  const actor = new FakeActor();
  const runs = manager({ getActors: () => [actor] });
  const plan = (operationId) => ({
    operationId,
    requestId: `request-${operationId}`,
    baseRunRevision: 0,
    intent: { activity: 'gathering', trigger: 'start' },
    effects: [
      { effectId: 'blind', kind: 'recordGatheringBlindRun', planned: null },
      { effectId: 'economy', kind: 'commitGatheringEconomy', planned: { phase: 'waitingStart' } }
    ]
  });
  // `createRun` persists the plan with its first effect already applying; a terminal plan does not.
  const leaveEconomyApplying = async (run, operationId, { carried = false } = {}) => {
    let current = carried
      ? run
      : await runs.updateExecutionJournal(
          actor,
          run.id,
          { type: 'effectApplying', effectId: 'blind' },
          { expectedRevision: run.runRevision, executionOperationId: operationId }
        );
    current = await runs.updateExecutionJournal(
      actor,
      run.id,
      { type: 'effectApplied', effectId: 'blind', receipt: { recorded: true } },
      { expectedRevision: current.runRevision, executionOperationId: operationId }
    );
    return runs.updateExecutionJournal(
      actor,
      run.id,
      { type: 'effectApplying', effectId: 'economy' },
      { expectedRevision: current.runRevision, executionOperationId: operationId }
    );
  };

  const active = await runs.createRun(
    actor,
    runData({ lifecycleVersion: 1 }),
    { executionPlan: plan('active-operation') }
  );
  await leaveEconomyApplying(active, 'active-operation', { carried: true });
  const history = await runs.createTerminalRun(
    actor,
    runData({ taskId: 'history-task', lifecycleVersion: 1 }),
    'succeeded',
    {},
    { executionPlan: plan('history-operation') }
  );
  await leaveEconomyApplying(history, 'history-operation');

  const fresh = manager({ getActors: () => [actor] });
  const result = await fresh.reconstructVersionedExecutions({
    operationId: 'history-operation'
  });

  assert.deepEqual(result, {
    success: true,
    scope: 'operation',
    operationId: 'history-operation',
    inspected: 1,
    reconstructed: 1,
    runs: [{
      actorUuid: actor.uuid,
      runId: history.id,
      status: 'succeeded',
      runRevision: 4,
      journalStatus: 'recoveryRequired'
    }]
  });
  assert.equal(fresh.getRun(actor, active.id).executionJournal.status, 'planned');
  assert.equal(fresh.getRun(actor, history.id).executionJournal.status, 'recoveryRequired');
  assert.deepEqual(
    fresh.getRun(actor, history.id).executionJournal.effects[0].receipt,
    { recorded: true }
  );

  const orphaned = await fresh.reconstructVersionedExecutions({ orphaned: true });
  assert.equal(orphaned.scope, 'orphaned');
  assert.equal(orphaned.inspected, 1);
  assert.equal(orphaned.reconstructed, 1);
  assert.equal(fresh.getRun(actor, active.id).executionJournal.status, 'recoveryRequired');

  await assert.rejects(
    () => fresh.reconstructVersionedExecutions(),
    /exactly one authority scope/i
  );
  await assert.rejects(
    () => fresh.reconstructVersionedExecutions({ operationId: 'active-operation', orphaned: true }),
    /exactly one authority scope/i
  );
});

test('GatheringRunManager normalizes missing and malformed containers', () => {
  const actor = new FakeActor();
  actor.flags.fabricate = {
    gatheringRuns: {
      active: {
        malformed: null,
        duplicateOld: {
          id: 'old',
          actorUuid: actor.uuid,
          userId: 'user-1',
          craftingSystemId: 'system-1',
          environmentId: 'env-1',
          taskId: 'task-1',
          status: 'waitingTime',
          startedAtWorldTime: 10,
          updatedAtWorldTime: 20,
          unknown: true
        },
        duplicateNew: {
          id: 'new',
          actorUuid: actor.uuid,
          userId: 'user-1',
          craftingSystemId: 'system-1',
          environmentId: 'env-1',
          taskId: 'task-1',
          status: 'inProgress',
          startedAtWorldTime: 30,
          updatedAtWorldTime: 40,
          blindLabel: 'Secret Spring'
        },
        terminalInActive: {
          id: 'terminal',
          craftingSystemId: 'system-1',
          environmentId: 'env-1',
          taskId: 'task-2',
          status: 'succeeded'
        }
      },
      history: 'not an array'
    }
  };

  const runs = manager();

  assert.deepEqual(runs.getActiveRuns(actor), [{
    id: 'new',
    actorUuid: actor.uuid,
    userId: 'user-1',
    craftingSystemId: 'system-1',
    environmentId: 'env-1',
    taskId: 'task-1',
    status: 'inProgress',
    startedAtWorldTime: 30,
    updatedAtWorldTime: 40,
    usedTools: [],
    createdResults: []
  }]);
  assert.deepEqual(runs.getRunHistory(actor), []);

  const emptyActor = new FakeActor('Empty');
  assert.deepEqual(runs.getActiveRuns(emptyActor), []);
  assert.deepEqual(runs.getRunHistory(emptyActor), []);
});

test('GatheringRunManager creates active runs with only canonical fields', async () => {
  const actor = new FakeActor();
  const runs = manager();

  const run = await runs.createRun(actor, runData({
    id: 'caller-id',
    taskName: 'Hidden Task',
    blindLabel: 'Generic Gather',
    environmentSnapshot: { name: 'Snapshot' },
    checkResult: { total: 18, leaked: 'allowed because checkResult is opaque' },
    usedTools: [{ actorUuid: actor.uuid, itemUuid: 'Item.tool', quantity: 1, label: 'Tool' }],
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.herb', quantity: 2, name: 'Herb', img: 'icons/herb.webp', leaked: 'dropped' }]
  }));

  assert.deepEqual(Object.keys(run), [
    'id',
    'actorUuid',
    'userId',
    'craftingSystemId',
    'environmentId',
    'taskId',
    'status',
    'startedAtWorldTime',
    'updatedAtWorldTime',
    'checkResult',
    'usedTools',
    'createdResults'
  ]);
  assert.equal(run.id, 'run-1');
  assert.equal(run.status, 'inProgress');
  assert.deepEqual(run.usedTools, [{ actorUuid: actor.uuid, itemUuid: 'Item.tool', quantity: 1, name: null, img: null }]);
  // name/img are canonical display fields for created results (for the run journal);
  // other extras (e.g. `leaked`) are still stripped.
  assert.deepEqual(run.createdResults, [
    { actorUuid: actor.uuid, itemUuid: 'Item.herb', quantity: 2, name: 'Herb', img: 'icons/herb.webp' }
  ]);
  assert.equal('blindLabel' in actor.flags.fabricate.gatheringRuns.active[run.id], false);
  assert.equal('environmentSnapshot' in actor.flags.fabricate.gatheringRuns.active[run.id], false);
});

test('GatheringRunManager preserves explicit lifecycle v1 state and pause preferences', async () => {
  const actor = new FakeActor();
  let now = 1000;
  const runs = manager({ nowWorldTime: () => now });
  const run = await runs.createWaitingRun(
    actor,
    runData({ lifecycleVersion: 1, completionMode: 'worldTime' }),
    { requiredSeconds: 120, initiatedAt: 1000, availableAt: 1120 }
  );

  assert.equal(run.lifecycleVersion, 1);
  assert.equal(run.runRevision, 0);
  assert.equal(run.completionMode, 'worldTime');
  assert.equal(run.pausedDurationSeconds, 0);

  now = 1030;
  const paused = await runs.pauseRun(actor, run.id, { expectedRevision: 0 });
  assert.deepEqual(paused.pauseState, { pausedAt: 1030, remainingSeconds: 90 });
  assert.deepEqual(runs.getMaturedWaitingRuns(5000), []);
  await assert.rejects(
    () => runs.completeRun(actor, paused, 'succeeded'),
    (error) => error.code === 'RUN_PAUSED'
  );

  now = 1130;
  const resumed = await runs.resumeRun(actor, run.id, { expectedRevision: 1 });
  assert.equal(resumed.timeGate.availableAt, 1220);
  assert.equal(resumed.pausedDurationSeconds, 100);
  assert.equal(resumed.runRevision, 2);

  const manual = await runs.setCompletionMode(actor, run.id, 'manual', { expectedRevision: 2 });
  assert.equal(manual.completionMode, 'manual');
  assert.equal(manual.runRevision, 3);
});

test('GatheringRunManager exposes only legacy and opted-in world-time runs for automatic completion', async () => {
  const actor = new FakeActor();
  const runs = manager({ getActors: () => [actor], nowWorldTime: () => 1000 });
  await runs.createWaitingRun(actor, runData({ taskId: 'legacy' }), {
    requiredSeconds: 10,
    initiatedAt: 0,
    availableAt: 10,
  });
  await runs.createWaitingRun(
    actor,
    runData({ taskId: 'manual', lifecycleVersion: 1, completionMode: 'manual' }),
    { requiredSeconds: 10, initiatedAt: 0, availableAt: 10 }
  );
  const automatic = await runs.createWaitingRun(
    actor,
    runData({ taskId: 'automatic', lifecycleVersion: 1, completionMode: 'worldTime' }),
    { requiredSeconds: 10, initiatedAt: 0, availableAt: 10 }
  );

  assert.deepEqual(
    runs.getMaturedWaitingRuns(10).map(({ run }) => run.taskId).sort(),
    ['automatic', 'legacy']
  );
  assert.equal(runs.canExecuteRun(automatic, 10), true);
});

test('GatheringRunManager allows a paused v1 run to be cancelled', async () => {
  const actor = new FakeActor();
  const runs = manager();
  const run = await runs.createWaitingRun(
    actor,
    runData({ lifecycleVersion: 1 }),
    { requiredSeconds: 120, initiatedAt: 1000, availableAt: 1120 }
  );
  await runs.pauseRun(actor, run.id, { expectedRevision: 0 });

  const cancelled = await runs.cancelRun(actor, run.id);

  assert.equal(cancelled.status, 'cancelled');
  assert.equal(runs.getActiveRun(actor, run.id), null);
});

test('GatheringRunManager checks v1 revisions against the fresh actor record', async () => {
  const actor = new FakeActor();
  const firstManager = manager();
  const secondManager = manager();
  const created = await firstManager.createWaitingRun(
    actor,
    runData({ lifecycleVersion: 1 }),
    { requiredSeconds: 120, initiatedAt: 1000, availableAt: 1120 }
  );
  secondManager.getActiveRun(actor, created.id);

  await firstManager.setCompletionMode(actor, created.id, 'worldTime', { expectedRevision: 0 });

  await assert.rejects(
    () => secondManager.pauseRun(actor, created.id, { expectedRevision: 0 }),
    (error) => error.code === 'STALE_RUN_REVISION'
  );
  secondManager.invalidateCache();
  assert.equal(secondManager.getActiveRun(actor, created.id).completionMode, 'worldTime');
  assert.equal(secondManager.getActiveRun(actor, created.id).pauseState, undefined);
});

test('GatheringRunManager updates execution evidence in terminal history by run id', async () => {
  const actor = new FakeActor();
  const runs = manager();
  const terminal = await runs.createTerminalRun(
    actor,
    runData({ lifecycleVersion: 1 }),
    'succeeded',
    {}
  );
  const plan = {
    operationId: 'operation-1',
    requestId: 'request-1',
    baseRunRevision: 0,
    intent: { taskId: 'task-1' },
    effects: [{ effectId: 'award', kind: 'awardItems', planned: { componentId: 'herb' } }],
  };

  await runs.updateExecutionJournal(terminal.actorUuid && actor, terminal.id, {
    type: 'plan',
    plan,
  }, { expectedRevision: 0 });
  await assert.rejects(
    () => runs.updateExecutionJournal(actor, terminal.id, {
      type: 'effectApplying',
      effectId: 'award',
    }, { expectedRevision: 1, executionOperationId: 'wrong-operation' }),
    (error) => error.code === 'EXECUTION_OPERATION_MISMATCH'
  );
  await runs.updateExecutionJournal(actor, terminal.id, {
    type: 'effectApplying',
    effectId: 'award',
  }, { expectedRevision: 1, executionOperationId: 'operation-1' });
  await runs.updateExecutionJournal(actor, terminal.id, {
    type: 'effectApplied',
    effectId: 'award',
    receipt: { itemUuid: 'Item.herb' },
  }, { expectedRevision: 2, executionOperationId: 'operation-1' });
  const committed = await runs.updateExecutionJournal(actor, terminal.id, {
    type: 'commit',
    outcome: { status: 'succeeded' },
  }, { expectedRevision: 3, executionOperationId: 'operation-1' });

  assert.equal(committed.executionJournal.status, 'committed');
  assert.deepEqual(committed.executionJournal.effects[0].receipt, { itemUuid: 'Item.herb' });
  assert.equal(runs.getActiveRun(actor, terminal.id), null);
  assert.equal(runs.getRunHistory(actor)[0].id, terminal.id);
  assert.equal(runs.getRunHistory(actor)[0].runRevision, 4);
});

test('GatheringRunManager preserves future lifecycle records and refuses mutation', async () => {
  const actor = new FakeActor();
  actor.flags.fabricate = {
    gatheringRuns: {
      active: {
        future: {
          id: 'future',
          lifecycleVersion: 2,
          craftingSystemId: 'system-1',
          environmentId: 'env-1',
          taskId: 'task-1',
          status: 'waitingTime',
          startedAtWorldTime: 0,
          updatedAtWorldTime: 0,
          timeGate: { requiredSeconds: 10, initiatedAt: 0, availableAt: 10 },
          futureState: { opaque: true },
        },
      },
      history: [
        {
          id: 'future-history',
          lifecycleVersion: 2,
          craftingSystemId: 'system-1',
          environmentId: 'env-1',
          taskId: 'task-history',
          status: 'futureTerminal',
          futureState: { opaque: ['keep-me'] },
        },
      ],
    },
  };
  const originalContainer = structuredClone(actor.flags.fabricate.gatheringRuns);
  const runs = manager({ getActors: () => [actor] });

  assert.equal(runs.getActiveRun(actor, 'future').lifecycleVersion, 2);
  assert.deepEqual(runs.getMaturedWaitingRuns(100), []);
  await runs.removeRunsForSystem('system-1');
  await runs.removeRunsForEnvironment('env-1');
  await runs.removeRunsForTask('task-1');
  await runs.removeRunsForTask('task-history');
  await assert.rejects(
    () => runs.cancelRun(actor, 'future'),
    (error) => error.code === 'UNSUPPORTED_LIFECYCLE_VERSION'
  );
  assert.equal(actor.setFlagCalls.length, 0);
  assert.deepEqual(actor.flags.fabricate.gatheringRuns, originalContainer);
});

test('GatheringRunManager keeps unsupported run data byte-shaped during unrelated writes', async () => {
  const actor = new FakeActor();
  const future = {
    id: 'future',
    lifecycleVersion: 2,
    craftingSystemId: 'system-1',
    environmentId: 'env-1',
    taskId: 'future-task',
    status: 'futureWaiting',
    startedAtWorldTime: 0,
    updatedAtWorldTime: 0,
    futureState: { opaque: ['keep-me'] },
  };
  actor.flags.fabricate = { gatheringRuns: { active: { future }, history: [] } };
  const runs = manager();

  await runs.createRun(actor, runData({ taskId: 'legacy-task' }));

  assert.deepEqual(actor.flags.fabricate.gatheringRuns.active.future, future);
});

test('GatheringRunManager rejects persistence failures without dirtying the cache', async () => {
  const actor = new RejectingActor();
  const runs = manager();

  await assert.rejects(
    () => runs.createRun(actor, runData()),
    /setFlag failed/
  );

  assert.equal(actor.flags.fabricate, undefined);
  assert.deepEqual(runs.getActiveRuns(actor), []);
  assert.deepEqual(runs.getRunHistory(actor), []);
});

test('GatheringRunManager blocks duplicate active runs for one task', async () => {
  const actor = new FakeActor();
  const runs = manager();
  await runs.createRun(actor, runData());

  await assert.rejects(
    () => runs.createRun(actor, runData({ environmentId: 'env-2' })),
    error => error instanceof GatheringRunManagerError && error.code === 'DUPLICATE_ACTIVE_TASK'
  );

  assert.equal(runs.getActiveRuns(actor).length, 1);
});

test('GatheringRunManager blocks duplicate active runs using trimmed task IDs', async () => {
  const actor = new FakeActor();
  const runs = manager();
  await runs.createRun(actor, runData({ taskId: 'task-trimmed' }));

  await assert.rejects(
    () => runs.createRun(actor, runData({ taskId: ' task-trimmed ' })),
    error => error instanceof GatheringRunManagerError && error.code === 'DUPLICATE_ACTIVE_TASK'
  );
});

test('GatheringRunManager rejects waitingTime active runs without a valid time gate', async () => {
  const actor = new FakeActor();
  const runs = manager();

  await assert.rejects(
    () => runs.createRun(actor, runData({ status: 'waitingTime' })),
    error => error instanceof GatheringRunManagerError && error.code === 'INVALID_TIME_GATE'
  );

  assert.deepEqual(runs.getActiveRuns(actor), []);
});

test('GatheringRunManager drops persisted waitingTime active records without a valid time gate', async () => {
  const actor = new FakeActor();
  actor.flags.fabricate = {
    gatheringRuns: {
      active: {
        malformedWaiting: {
          id: 'malformed-waiting',
          actorUuid: actor.uuid,
          userId: 'user-1',
          craftingSystemId: 'system-1',
          environmentId: 'env-1',
          taskId: 'task-waiting',
          status: 'waitingTime',
          startedAtWorldTime: 10,
          updatedAtWorldTime: 20
        }
      },
      history: []
    }
  };
  const runs = manager();

  assert.deepEqual(runs.getActiveRuns(actor), []);
  const run = await runs.createRun(actor, runData({ taskId: 'task-waiting' }));
  assert.equal(run.taskId, 'task-waiting');
});

test('GatheringRunManager keeps terminal identity refs from the active run', async () => {
  const actor = new FakeActor();
  const runs = manager();
  const run = await runs.createRun(actor, runData({
    craftingSystemId: 'system-original',
    environmentId: 'env-original',
    taskId: 'task-original'
  }));

  const completed = await runs.completeRun(actor, run, 'succeeded', {
    craftingSystemId: 'system-conflicting',
    environmentId: 'env-conflicting',
    taskId: 'task-conflicting',
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.herb', quantity: 1 }]
  });

  assert.equal(completed.craftingSystemId, 'system-original');
  assert.equal(completed.environmentId, 'env-original');
  assert.equal(completed.taskId, 'task-original');
  assert.equal(runs.getRunHistory(actor)[0].taskId, 'task-original');
});

test('GatheringRunManager retains permitted failure awards across completion and fresh reload', async () => {
  const actor = new FakeActor();
  const runs = manager();
  const failedRun = await runs.createRun(actor, runData({ taskId: 'task-failed' }));
  const cancelledRun = await runs.createRun(actor, runData({ taskId: 'task-cancelled' }));

  const failed = await runs.completeRun(actor, failedRun, 'failed', {
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.herb', quantity: 1 }]
  });
  const cancelled = await runs.completeRun(actor, cancelledRun, 'cancelled', {
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.ore', quantity: 1 }]
  });

  assert.deepEqual(failed.createdResults, [{ actorUuid: actor.uuid, itemUuid: 'Item.herb', quantity: 1, name: null, img: null }]);
  assert.deepEqual(cancelled.createdResults, []);
  assert.deepEqual(manager().getRunHistory(actor).map(run => run.createdResults), [[], failed.createdResults]);
});

test('GatheringRunManager preserves waiting time gates on completion and cancellation', async () => {
  const actor = new FakeActor();
  const runs = manager({ nowWorldTime: () => 1000 });
  const timeRequirement = { minutes: 45 };
  const expectedGate = {
    requiredSeconds: 2700,
    availableAt: 3700,
    initiatedAt: 1000
  };

  const completedRun = await runs.createWaitingRun(actor, runData({ taskId: 'task-complete' }), timeRequirement);
  const cancelledRun = await runs.createWaitingRun(actor, runData({ taskId: 'task-cancel' }), timeRequirement);

  const completed = await runs.completeRun(actor, completedRun, 'succeeded');
  const cancelled = await runs.cancelRun(actor, cancelledRun.id);

  assert.deepEqual(completed.timeGate, expectedGate);
  assert.deepEqual(cancelled.timeGate, expectedGate);
  assert.deepEqual(runs.getRunHistory(actor).map(run => run.timeGate), [expectedGate, expectedGate]);
});

test('GatheringRunManager drops malformed run item refs', async () => {
  const actor = new FakeActor();
  const runs = manager();

  const run = await runs.createRun(actor, runData({
    usedTools: [
      { actorUuid: actor.uuid, itemUuid: 'Item.valid-tool', quantity: 1 },
      { actorUuid: actor.uuid, quantity: 1 },
      { itemUuid: 'Item.missing-actor', quantity: 1 }
    ],
    createdResults: [
      { actorUuid: actor.uuid, itemUuid: 'Item.valid-result', quantity: 2 },
      { actorUuid: '', itemUuid: 'Item.invalid-result', quantity: 1 },
      { actorUuid: actor.uuid, itemUuid: null, quantity: 1 }
    ]
  }));

  assert.deepEqual(run.usedTools, [{ actorUuid: actor.uuid, itemUuid: 'Item.valid-tool', quantity: 1, name: null, img: null }]);
  assert.deepEqual(run.createdResults, [{ actorUuid: actor.uuid, itemUuid: 'Item.valid-result', quantity: 2, name: null, img: null }]);
});

test('GatheringRunManager creates terminal history directly for immediate attempts', async () => {
  const actor = new FakeActor();
  let worldTime = 2000;
  let id = 0;
  const runs = manager({
    randomID: () => `terminal-${++id}`,
    nowWorldTime: () => worldTime
  });

  const succeeded = await runs.createTerminalRun(actor, runData({ taskId: 'task-success' }), 'succeeded', {
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.herb', quantity: 3 }]
  });
  worldTime += 10;
  const failed = await runs.createTerminalRun(actor, runData({ taskId: 'task-failed' }), 'failed', {
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.failure-award', quantity: 1 }]
  });

  assert.equal(succeeded.status, 'succeeded');
  assert.deepEqual(succeeded.createdResults, [{ actorUuid: actor.uuid, itemUuid: 'Item.herb', quantity: 3, name: null, img: null }]);
  assert.equal(failed.status, 'failed');
  assert.deepEqual(failed.createdResults, [{ actorUuid: actor.uuid, itemUuid: 'Item.failure-award', quantity: 1, name: null, img: null }]);
  assert.deepEqual(manager().getRunHistory(actor)[0].createdResults, failed.createdResults);
  assert.deepEqual(runs.getActiveRuns(actor), []);
  assert.deepEqual(runs.getRunHistory(actor).map(run => run.taskId), ['task-failed', 'task-success']);
});

test('GatheringRunManager blocks direct terminal creation when the task is already active', async () => {
  const actor = new FakeActor();
  const runs = manager();
  await runs.createRun(actor, runData({ taskId: 'task-active' }));

  await assert.rejects(
    () => runs.createTerminalRun(actor, runData({ taskId: ' task-active ' }), 'succeeded'),
    error => error instanceof GatheringRunManagerError && error.code === 'DUPLICATE_ACTIVE_TASK'
  );

  assert.deepEqual(runs.getRunHistory(actor), []);
});

test('GatheringRunManager caps directly-created terminal history at 50', async () => {
  const actor = new FakeActor();
  let worldTime = 3000;
  let id = 0;
  const runs = manager({
    randomID: () => `terminal-${++id}`,
    nowWorldTime: () => worldTime
  });

  for (let index = 0; index < GATHERING_RUN_HISTORY_LIMIT + 1; index += 1) {
    worldTime += 1;
    await runs.createTerminalRun(actor, runData({ taskId: `task-${index}` }), 'succeeded');
  }

  const history = runs.getRunHistory(actor);
  assert.equal(history.length, GATHERING_RUN_HISTORY_LIMIT);
  assert.equal(history[0].taskId, 'task-50');
  assert.equal(history.at(-1).taskId, 'task-1');
  assert.equal(history.some(run => run.taskId === 'task-0'), false);
});

test('GatheringRunManager completes terminal runs newest-first and caps history at 50', async () => {
  const actor = new FakeActor();
  let worldTime = 1000;
  let id = 0;
  const runs = manager({
    randomID: () => `run-${++id}`,
    nowWorldTime: () => worldTime
  });

  for (let index = 0; index < GATHERING_RUN_HISTORY_LIMIT + 1; index += 1) {
    worldTime += 1;
    const run = await runs.createRun(actor, runData({ taskId: `task-${index}` }));
    worldTime += 1;
    await runs.completeRun(actor, run, index % 2 === 0 ? 'succeeded' : 'failed', {
      createdResults: [{ actorUuid: actor.uuid, itemUuid: `Item.${index}`, quantity: 1 }]
    });
  }

  const history = runs.getRunHistory(actor);
  assert.equal(runs.getActiveRuns(actor).length, 0);
  assert.equal(history.length, GATHERING_RUN_HISTORY_LIMIT);
  assert.equal(history[0].taskId, 'task-50');
  assert.equal(history.at(-1).taskId, 'task-1');
  assert.equal(history.some(run => run.taskId === 'task-0'), false);
  assert.ok(history.every(run => Number.isFinite(run.completedAtWorldTime)));
});

// The V13 write list for one create-then-complete (issue 1842 characterisation).
function acknowledgedWriteGolden(run) {
  const terminal = { ...run, status: 'succeeded', completedAtWorldTime: 1000 };
  return [
    { namespace: 'fabricate', key: 'gatheringRuns', value: { active: { [run.id]: run }, history: [] } },
    {
      namespace: 'fabricate',
      key: 'gatheringRuns',
      value: { active: { [`-=${run.id}`]: null }, history: [terminal] }
    }
  ];
}

forEachDeletionForm('GatheringRunManager commits history and active deletions in one acknowledged flag update', async (deletion) => {
  deletion.apply();
  const actor = new FakeActor();
  const runs = manager();
  const run = await runs.createWaitingRun(actor, runData({ taskId: 'task-time' }), { minutes: 1 });
  const golden = acknowledgedWriteGolden(structuredClone(run));

  await runs.completeRun(actor, run, 'succeeded');

  assert.deepEqual(actor.setFlagCalls, deletion.expect(golden));
  deletion.assertOperators(actor.setFlagCalls, 1);
  assert.deepEqual(Object.keys(actor.flags.fabricate.gatheringRuns.active), []);
  assert.equal(actor.flags.fabricate.gatheringRuns.history[0].taskId, 'task-time');
  assert.deepEqual(runs.getActiveRuns(actor), []);
});

forEachDeletionForm('GatheringRunManager never addresses a dotted run id with a deletion', async (deletion) => {
  deletion.apply();
  const actor = new FakeActor();
  const ids = ['run-safe', 'run.dotted'];
  const runs = manager({ randomID: () => ids.shift(), getActors: () => [actor] });
  await runs.createRun(actor, runData({ craftingSystemId: 'system-x', taskId: 'task-a' }));
  await runs.createRun(actor, runData({ craftingSystemId: 'system-x', taskId: 'task-b' }));
  actor.setFlagCalls.length = 0;

  await runs.removeRunsForSystem('system-x');

  const write = { active: { '-=run-safe': null }, history: [] };
  assert.deepEqual(actor.setFlagCalls, deletion.expect([{ namespace: 'fabricate', key: 'gatheringRuns', value: write }]));
  deletion.assertOperators(actor.setFlagCalls, 1);
  assert.deepEqual(
    Object.keys(actor.flags.fabricate.gatheringRuns.active),
    ['run.dotted'],
    'the safe run is deleted and the dotted one is skipped rather than re-split onto another node'
  );
});

test('GatheringRunManager waiting runs store normalized time gate fields', async () => {
  const actor = new FakeActor();
  const runs = manager({ nowWorldTime: () => 500 });

  const run = await runs.createWaitingRun(actor, runData(), { hours: 1, minutes: 30 });

  assert.equal(run.status, 'waitingTime');
  assert.deepEqual(run.timeGate, {
    requiredSeconds: 5400,
    availableAt: 5900,
    initiatedAt: 500
  });
});

test('GatheringRunManager returns only matured active waiting runs across actors', async () => {
  const actor = new FakeActor('Gatherer');
  const otherActor = new FakeActor('Other');
  const actors = [actor, otherActor];
  let worldTime = 1000;
  const runs = manager({
    nowWorldTime: () => worldTime,
    getActors: () => actors
  });

  const ready = await runs.createWaitingRun(actor, runData({ taskId: 'ready' }), { minutes: 1 });
  const pending = await runs.createWaitingRun(actor, runData({ taskId: 'pending' }), { minutes: 5 });
  const otherReady = await runs.createWaitingRun(otherActor, runData({ taskId: 'other-ready' }), { minutes: 1 });

  worldTime = 1060;

  assert.deepEqual(
    runs.getMaturedWaitingRuns(worldTime).map(entry => [entry.actor.uuid, entry.run.id]),
    [
      [actor.uuid, ready.id],
      [otherActor.uuid, otherReady.id]
    ]
  );
  assert.equal(runs.getMaturedWaitingRuns(worldTime).some(entry => entry.run.id === pending.id), false);
});

test('GatheringRunManager clears an active run without writing terminal history', async () => {
  const actor = new FakeActor();
  const runs = manager();
  const run = await runs.createWaitingRun(actor, runData(), { minutes: 1 });

  const cleared = await runs.clearActiveRun(actor, run.id);

  assert.equal(cleared?.id, run.id);
  assert.deepEqual(runs.getActiveRuns(actor), []);
  assert.deepEqual(runs.getRunHistory(actor), []);
  assert.deepEqual(actor.flags.fabricate.gatheringRuns, { active: {}, history: [] });
});

test('GatheringRunManager cleanup by system, environment, and task removes matching active and history only', async () => {
  const actor = new FakeActor();
  const otherActor = new FakeActor('Other');
  const actors = [actor, otherActor];
  const runs = manager({ getActors: () => actors });

  const keep = await runs.createRun(actor, runData({ craftingSystemId: 'system-keep', environmentId: 'env-keep', taskId: 'task-keep' }));
  const bySystem = await runs.createRun(actor, runData({ craftingSystemId: 'system-delete', environmentId: 'env-a', taskId: 'task-a' }));
  await runs.completeRun(actor, bySystem, 'succeeded');
  await runs.createRun(actor, runData({ craftingSystemId: 'system-delete', environmentId: 'env-b', taskId: 'task-b' }));
  await runs.createRun(otherActor, runData({ craftingSystemId: 'system-keep', environmentId: 'env-delete', taskId: 'task-c' }));
  const byTaskHistory = await runs.createRun(otherActor, runData({ craftingSystemId: 'system-keep', environmentId: 'env-keep', taskId: 'task-delete' }));
  await runs.completeRun(otherActor, byTaskHistory, 'cancelled');

  await runs.removeRunsForSystem('system-delete');
  assert.equal(runs.getActiveRun(actor, keep.id)?.taskId, 'task-keep');
  assert.equal(runs.getActiveRuns(actor).some(run => run.craftingSystemId === 'system-delete'), false);
  assert.equal(runs.getRunHistory(actor).some(run => run.craftingSystemId === 'system-delete'), false);

  await runs.removeRunsForEnvironment('env-delete');
  assert.equal(runs.getActiveRuns(otherActor).some(run => run.environmentId === 'env-delete'), false);

  await runs.removeRunsForTask('task-delete', { environmentId: 'env-other' });
  assert.equal(runs.getRunHistory(otherActor).some(run => run.taskId === 'task-delete'), true);

  await runs.removeRunsForTask('task-delete', { environmentId: 'env-keep' });
  assert.equal(runs.getRunHistory(otherActor).some(run => run.taskId === 'task-delete'), false);
  assert.equal(runs.getActiveRun(actor, keep.id)?.taskId, 'task-keep');
});

/** Empties the actor's persisted active runs behind the manager, as another client's write would. */
function dropActiveRunsOutOfBand(actor) {
  const flags = actor.flags.fabricate;
  flags.gatheringRuns = { ...clonePlain(flags.gatheringRuns), active: {} };
}

async function cachedActorWithRun(name) {
  const actor = new FakeActor(name);
  const runs = manager();
  await runs.createRun(actor, runData());
  dropActiveRunsOutOfBand(actor);
  assert.equal(runs.getActiveRuns(actor).length, 1, 'the cache still holds the run');
  return { actor, runs };
}

test('GatheringRunManager invalidates by the actor or its uuid-first key, never by a bare id', async () => {
  const { actor, runs } = await cachedActorWithRun('Gatherer');
  assert.notEqual(actor.id, actor.uuid);

  runs.invalidateCache(actor.id);
  assert.equal(runs.getActiveRuns(actor).length, 1, 'a bare id misses the uuid-first key');
  runs.invalidateCache(actor);
  assert.deepEqual(runs.getActiveRuns(actor), []);

  const byKey = await cachedActorWithRun('Keyed');
  byKey.runs.invalidateCache(byKey.actor.uuid);
  assert.deepEqual(byKey.runs.getActiveRuns(byKey.actor), []);
});

test('GatheringRunManager clears every entry only for a nullish argument', async () => {
  const first = new FakeActor('First');
  const second = new FakeActor('Second');
  const runs = manager();
  await runs.createRun(first, runData());
  await runs.createRun(second, runData());
  dropActiveRunsOutOfBand(first);
  dropActiveRunsOutOfBand(second);

  const cachedCounts = () => [runs.getActiveRuns(first).length, runs.getActiveRuns(second).length];
  runs.invalidateCache({ name: 'Keyless' });
  assert.deepEqual(cachedCounts(), [1, 1], 'a keyless actor clears nothing');
  runs.invalidateCache('');
  assert.deepEqual(cachedCounts(), [1, 1], 'an empty key clears nothing');
  runs.invalidateCache(null);
  assert.deepEqual(runs.getActiveRuns(first), []);
  assert.deepEqual(runs.getActiveRuns(second), []);
});

test('GatheringRunManager invalidating a token actor leaves its world actor cached', async () => {
  const world = await cachedActorWithRun('A');
  const token = new FakeActor('A');
  token.uuid = 'Scene.s.Token.t.Actor.a';
  await world.runs.createRun(token, runData());
  dropActiveRunsOutOfBand(token);
  assert.equal(world.actor.id, token.id);

  world.runs.invalidateCache(token);
  assert.deepEqual(world.runs.getActiveRuns(token), []);
  const worldRuns = world.runs.getActiveRuns(world.actor);
  assert.equal(worldRuns.length, 1, 'the world actor entry is untouched');
});

function mergeObjects(previous, next) {
  if (!next || typeof next !== 'object' || Array.isArray(next)) {
    return clonePlain(next);
  }

  const isMap = previous && typeof previous === 'object' && !Array.isArray(previous);
  const merged = isMap ? clonePlain(previous) : {};
  for (const [key, value] of Object.entries(next)) {
    const deleted = deletedKey(key, value);
    if (deleted !== null) delete merged[deleted];
    else merged[key] = mergeObjects(merged[key], value);
  }
  return merged;
}

function clonePlain(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}
