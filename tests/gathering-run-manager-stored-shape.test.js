/**
 * Pins what GatheringRunManager writes and skips, byte for byte, before its normalization,
 * removal and journal reconstruction moved out of the class (#3875): a stored container with
 * every kind of record it reads, a history settlement kept only on a legacy run, the record
 * kinds a removal leaves alone, and the writes a reconstruction makes.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';

const GOLDEN = new URL('fixtures/gatheringRunStoredShape.golden.json', import.meta.url);

class FakeActor {
  constructor(name) {
    this.id = name.toLowerCase();
    this.uuid = `Actor.${this.id}`;
    this.flags = {};
    this.writes = [];
  }

  getFlag(namespace, key) {
    return this.flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this.writes.push(structuredClone(value));
    this.flags[namespace] ??= {};
    this.flags[namespace][key] = structuredClone(value);
    return this;
  }
}

const ref = (taskId, extra = {}) => ({
  craftingSystemId: 'system-1',
  environmentId: 'env-1',
  taskId,
  ...extra,
});

/** Every record kind the container reader meets: rich, gated, gateless, odd, tied and future. */
const RICH_FLAG = Object.freeze({
  active: {
    waiting: {
      id: 'waiting',
      ...ref('task-wait'),
      userId: 'user-1',
      status: 'waitingTime',
      startedAtWorldTime: '100',
      timeGate: { hours: 2, initiatedAt: 100 },
      riskLevel: 'unsafe',
      realmIds: ['realm-a', '', null],
      componentSourceActorUuids: ['Actor.a'],
      chatMessageIds: ['m1', ''],
      revealEvents: [{ taskId: 'x' }],
      checkResult: { total: 12 },
      economyEvidence: { stamina: 2 },
      conditionSnapshot: 'not an object',
      usedTools: [
        { actorUuid: 'Actor.gatherer', itemUuid: 'Item.t', name: 'Axe', extra: 1 },
        { name: 'no actor' },
      ],
      createdResults: [{ actorUuid: 'Actor.gatherer', componentId: 'c-1', img: 'a.webp' }],
      unknown: 'dropped',
    },
    gated: {
      id: 'gated',
      ...ref('task-gate'),
      status: 'waitingTime',
      timeGate: { availableAt: 500, initiatedAt: 200 },
    },
    noGate: { id: 'no-gate', ...ref('task-nogate'), status: 'waitingTime' },
    odd: { ...ref('task-odd'), status: 'paused?' },
  },
  history: [
    {
      id: 'cancelled',
      ...ref('task-c'),
      status: 'cancelled',
      updatedAtWorldTime: 300,
      createdResults: [{ actorUuid: 'Actor.gatherer', componentId: 'c-2' }],
    },
    { id: 'b-tie', ...ref('task-t'), status: 'succeeded', completedAtWorldTime: 400 },
    { id: 'a-tie', ...ref('task-t'), status: 'failed', completedAtWorldTime: 400 },
    {
      id: 'future',
      ...ref('task-f'),
      status: 'succeeded',
      lifecycleVersion: 99,
      futureField: { kept: true },
    },
    { id: 'active-in-history', ...ref('task-h'), status: 'inProgress' },
    {
      id: 'settled-current',
      ...ref('task-s'),
      status: 'succeeded',
      completedAtWorldTime: 50,
      lifecycleVersion: 1,
      historySettlement: { awards: 'complete' },
    },
    {
      id: 'settled-legacy',
      ...ref('task-s'),
      status: 'succeeded',
      completedAtWorldTime: 40,
      historySettlement: { awards: 'complete' },
    },
  ],
});

function storedActor(name = 'Gatherer', flag = RICH_FLAG) {
  const actor = new FakeActor(name);
  actor.flags.fabricate = { gatheringRuns: structuredClone(flag) };
  return actor;
}

function manager(actors) {
  let id = 0;
  return new GatheringRunManager({
    randomID: () => `run-${++id}`,
    nowWorldTime: () => 1000,
    getUserId: () => 'user-1',
    getActors: () => actors,
  });
}

test('a write stores every record kind it read in the pinned shape and order', async () => {
  const actor = storedActor();
  await manager([actor]).createRun(
    actor,
    ref('fresh', { craftingSystemId: 's', environmentId: 'e' })
  );
  // Compared as serialized text, so key order is pinned as well as values.
  assert.equal(
    JSON.stringify(actor.flags.fabricate.gatheringRuns),
    JSON.stringify(JSON.parse(readFileSync(GOLDEN, 'utf8')))
  );
});

test('a removal skips a future record, and writes only an actor it changed', async () => {
  const actor = storedActor();
  const other = storedActor('Other', { active: {}, history: [] });
  const runs = manager([actor, other]);
  await runs.removeRunsForSystem('system-1');
  assert.equal(other.writes.length, 0, 'an actor with nothing to remove is not written');
  assert.equal(actor.writes.length, 1, 'one write per changed actor');
  assert.deepEqual(runs.getActiveRuns(actor), []);
  const history = runs.getRunHistory(actor);
  assert.deepEqual(
    history.map((run) => run.id),
    ['future'],
    'a future lifecycle record is never removed'
  );
  assert.deepEqual(history[0].futureField, { kept: true });
});

test('a removal by an empty id, or matching nothing, writes nothing', async () => {
  const actor = storedActor();
  const runs = manager([actor]);
  await runs.removeRunsForSystem('');
  await runs.removeRunsForEnvironment(null);
  await runs.removeRunsForTask(undefined);
  await runs.removeRunsForTask('task-wait', { environmentId: 'env-other' });
  assert.equal(actor.writes.length, 0);
});

test('a removal by task within a place leaves the task elsewhere', async () => {
  const actor = storedActor();
  const runs = manager([actor]);
  await runs.removeRunsForTask('task-t', { environmentId: 'env-1' });
  const ids = runs.getRunHistory(actor).map((run) => run.id);
  assert.deepEqual(ids, ['cancelled', 'settled-current', 'settled-legacy', 'future']);
});

test('a reconstruction with no applying journal inspects nothing and writes nothing', async () => {
  const actor = storedActor();
  const result = await manager([actor]).reconstructVersionedExecutions({ orphaned: true });
  assert.deepEqual(result, {
    success: true,
    scope: 'orphaned',
    operationId: null,
    inspected: 0,
    reconstructed: 0,
    runs: [],
  });
  assert.equal(actor.writes.length, 0);
});

test('a pause, resume or completion mode change finds only an active run', async () => {
  const actor = storedActor('Gatherer', { active: {}, history: [] });
  const runs = manager([actor]);
  const archived = await runs.createTerminalRun(actor, ref('done', { lifecycleVersion: 1 }));
  const before = actor.writes.length;
  const expectedRevision = archived.runRevision;
  assert.equal(await runs.pauseRun(actor, archived.id, { expectedRevision }), null);
  assert.equal(await runs.resumeRun(actor, archived.id, { expectedRevision }), null);
  const mode = await runs.setCompletionMode(actor, archived.id, 'worldTime', { expectedRevision });
  assert.equal(mode, null);
  assert.equal(actor.writes.length, before, 'an archived run is not written');
});
