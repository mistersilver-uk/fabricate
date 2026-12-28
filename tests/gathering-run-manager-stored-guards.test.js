/**
 * Pins guards of GatheringRunManager's stored shape that no other test reached (#3875): the history
 * limit when a stored container is read back, every field a start picks surviving the start and the
 * completion, an award choice's fields and settle journal among them, and the reload
 * reconstruction's guards.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';
import {
  normalizeGatheringRun,
  normalizeGatheringRunContainer,
  normalizeGatheringTimeGate,
} from '../src/systems/gatheringRunRecord.js';

class FakeActor {
  constructor(name = 'Gatherer') {
    this.id = name.toLowerCase();
    this.uuid = `Actor.${this.id}`;
    this.flags = {};
    this.writes = 0;
  }

  getFlag(namespace, key) {
    return this.flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this.writes += 1;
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

function manager(actors) {
  let id = 0;
  return new GatheringRunManager({
    randomID: () => `run-${++id}`,
    nowWorldTime: () => 1000,
    getUserId: () => 'user-1',
    getActors: () => actors,
  });
}

function stored(flag) {
  const actor = new FakeActor();
  actor.flags.fabricate = { gatheringRuns: structuredClone(flag) };
  return actor;
}

test('a stored history over the limit is read back as its newest 50 runs', () => {
  const history = Array.from({ length: 53 }, (_, index) => ({
    id: `run-${String(index).padStart(2, '0')}`,
    ...ref('task'),
    status: 'succeeded',
    completedAtWorldTime: index,
  }));
  const actor = stored({ active: {}, history });
  const read = manager([actor]).getRunHistory(actor);
  assert.equal(read.length, 50);
  assert.equal(read[0].id, 'run-52');
  assert.equal(read.at(-1).id, 'run-03');
});

const ITEM = Object.freeze({ actorUuid: 'Actor.gatherer', itemUuid: 'Item.x', quantity: 1 });

/** A value for each field a start picks that the record keeps, each distinct from its default. */
const PICKED = Object.freeze({
  timeGate: { requiredSeconds: 60, initiatedAt: 1000, availableAt: 1060 },
  checkResult: { total: 1 },
  economyEvidence: { stamina: 1 },
  conditionSnapshot: { weather: 'rain' },
  characterModifierSnapshot: { modifiers: 1 },
  riskLevel: 'unsafe',
  realmIds: ['realm-a'],
  componentSourceActorUuids: ['Actor.source'],
  encounterOutcome: { met: true },
  chatMessageIds: ['message-1'],
  revealEvents: [{ taskId: 'task' }],
  usedTools: [ITEM],
  createdResults: [ITEM],
  resolutionSnapshot: { kind: 'check', mode: 'simple' },
  groupAwards: [
    { choiceId: 'roll', chooser: 'rolled', awardStrategy: 'anyOne', count: 0, selections: [] },
  ],
  pendingAwardChoices: [{ choiceId: 'pick', awardStrategy: 'anyOne', count: 1, alternatives: [] }],
});

/** Whether a stored field holds a value: a list holds at least one entry. */
const present = (value) => (Array.isArray(value) ? value.length > 0 : value != null);

const plan = (operationId) => ({
  operationId,
  requestId: `request-${operationId}`,
  baseRunRevision: 0,
  intent: { activity: 'gathering' },
  effects: [{ effectId: 'presentation', kind: 'publishGatheringCompletion', planned: null }],
});

test('every field a start picks is stored, read back and kept by the completion', async () => {
  const actor = new FakeActor();
  const runs = manager([actor]);
  const start = { ...ref('task'), ...PICKED, lifecycleVersion: 1, completionMode: 'worldTime' };
  const run = await runs.createWaitingRun(actor, start);
  const reread = manager([actor]).getActiveRun(actor, run.id);
  for (const field of [...Object.keys(PICKED), 'completionMode']) {
    assert.ok(present(reread[field]), `${field} is stored at start`);
  }
  const completed = await runs.completeRun(actor, reread, 'succeeded', {});
  for (const field of Object.keys(PICKED)) {
    if (field === 'createdResults') continue;
    assert.ok(present(completed[field]), `${field} survives the completion`);
  }
  assert.deepEqual(completed.createdResults, [], 'a completion writes its own created results');
});

test('a start stores the journal it is given, and a legacy start its history settlement', async () => {
  const actor = new FakeActor();
  const runs = manager([actor]);
  const planned = await runs.createRun(actor, { ...ref('journal'), lifecycleVersion: 1 });
  const journal = (
    await runs.updateExecutionJournal(
      actor,
      planned.id,
      { type: 'plan', plan: plan('op-1') },
      {
        expectedRevision: planned.runRevision,
      }
    )
  ).executionJournal;
  const other = new FakeActor('Other');
  const copied = await manager([other]).createRun(other, {
    ...ref('journal'),
    lifecycleVersion: 1,
    executionJournal: journal,
    awardChoiceJournal: journal,
  });
  assert.equal(copied.executionJournal?.operationId, 'op-1');
  assert.equal(copied.awardChoiceJournal?.operationId, 'op-1');
  const legacy = await manager([other]).createRun(other, {
    ...ref('legacy'),
    historySettlement: { awards: 'pending' },
  });
  assert.deepEqual(legacy.historySettlement, { awards: 'pending' });
});

/** A run whose journal of `operationId` is applying its first effect, or with `begin` false only
 *  planned, written by the manager so its shape is the stored one. */
async function journaledRecord(operationId, { begin = true } = {}) {
  const actor = new FakeActor('Source');
  const runs = manager([actor]);
  const data = { ...ref(`task-${operationId}`), lifecycleVersion: 1 };
  const run = await runs.createRun(actor, data, begin ? { executionPlan: plan(operationId) } : {});
  if (!begin) {
    const transition = { type: 'plan', plan: plan(operationId) };
    await runs.updateExecutionJournal(actor, run.id, transition, {
      expectedRevision: run.runRevision,
    });
  }
  return actor.flags.fabricate.gatheringRuns.active[run.id];
}

test('a reconstruction leaves a planned journal with nothing applying', async () => {
  const record = await journaledRecord('op-quiet', { begin: false });
  assert.ok(record.executionJournal.effects.every((effect) => effect.phase === 'planned'));
  const actor = stored({ active: { [record.id]: record }, history: [] });
  const result = await manager([actor]).reconstructVersionedExecutions({ orphaned: true });
  assert.equal(result.inspected, 0);
  assert.equal(actor.writes, 0);
});

test('a reconstruction leaves a run of a lifecycle it does not own', async () => {
  const record = await journaledRecord('op-future');
  const future = { ...record, lifecycleVersion: 99 };
  const actor = stored({ active: {}, history: [{ ...future, status: 'succeeded' }] });
  const result = await manager([actor]).reconstructVersionedExecutions({ orphaned: true });
  assert.equal(result.inspected, 0);
  assert.equal(actor.writes, 0);
});

test('a reconstruction reads each actor afresh, not from what this manager cached', async () => {
  const actor = stored({ active: {}, history: [] });
  const runs = manager([actor]);
  assert.deepEqual(runs.getActiveRuns(actor), [], 'the empty container is cached');
  const record = await journaledRecord('op-late');
  actor.flags.fabricate.gatheringRuns.active[record.id] = record;
  const result = await runs.reconstructVersionedExecutions({ operationId: 'op-late' });
  assert.equal(result.reconstructed, 1);
  assert.equal(
    actor.flags.fabricate.gatheringRuns.active[record.id].executionJournal.status,
    'recoveryRequired'
  );
});

test('a reader called without a clock is refused by name, even with no options', () => {
  const refused = { name: 'TypeError', code: 'RUN_CLOCK_REQUIRED' };
  assert.throws(() => normalizeGatheringRunContainer({ active: {}, history: [] }), refused);
  assert.throws(() => normalizeGatheringRun({ id: 'run', ...ref('task') }), refused);
  assert.throws(() => normalizeGatheringTimeGate({ hours: 1 }), refused);
  const now = () => 0;
  assert.deepEqual(normalizeGatheringRunContainer(undefined, { now }), { active: {}, history: [] });
});
