import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeRunSnapshot, runResolutionMode } from '../src/systems/gatheringRunSnapshot.js';

import { blindLibraryTask, makeBlindWorld } from './helpers/gathering-blind-runs.js';
import { routedRoll, routedSystemCheck } from './helpers/gathering.js';
import {
  FakeActor,
  makeTimedEngine,
  playerViewer,
  realmRunManager,
} from './helpers/gatheringAttemptHarness.js';

// The start values pass a roll of 18 (dc 15, 'Iron' tier); every live edit below would fail it.
function startCheck() {
  return routedSystemCheck({ failureTierName: 'Barren' });
}

function editCheckAfterStart(system) {
  system.gatheringCraftingCheck.routed.dc = 30;
  system.gatheringCraftingCheck.routed.relativeOutcomes[0].name = 'Copper';
  system.gatheringCraftingCheck.failureResultPolicy = 'never';
}

function routedTimedWorld({ timeRequirement = { minutes: 1 } } = {}) {
  const actor = new FakeActor();
  const state = { worldTime: 1000 };
  const runManager = realmRunManager(actor, state);
  const system = {
    id: 'system-a',
    enabled: true,
    features: { gathering: true },
    components: [{ id: 'comp-a' }],
    gatheringCraftingCheck: startCheck(),
  };
  const environment = {
    id: 'env-a',
    craftingSystemId: 'system-a',
    name: 'Old Mine',
    enabled: true,
    selectionMode: 'targeted',
    sceneUuid: null,
    tasks: [
      {
        id: 'task-a',
        name: 'Gather Iron',
        enabled: true,
        resolutionMode: 'routed',
        toolIds: [],
        timeRequirement,
        resultGroups: [
          {
            id: 'group-a',
            name: 'Iron',
            results: [{ id: 'r-a', componentId: 'comp-a', quantity: 2 }],
          },
        ],
      },
    ],
  };
  const engine = makeTimedEngine({
    timedActor: actor,
    runManager,
    isPrimaryGM: () => true,
    resumeTimedRuns: () => true,
    getSystems: () => [system],
    environmentStore: {
      list: () => [environment],
      get: (id) => (id === 'env-a' ? environment : null),
    },
    getRunViewer: async () => playerViewer,
  });
  const start = () =>
    engine.startAttempt({ viewer: playerViewer, actor, environmentId: 'env-a', taskId: 'task-a' });
  const mature = async () => {
    state.worldTime += 60;
    routedRoll(true);
    try {
      return await engine.processWorldTime(state.worldTime);
    } finally {
      delete globalThis.Roll;
    }
  };
  return { actor, state, runManager, system, environment, engine, start, mature };
}

function keysDeep(value, found = new Set()) {
  if (!value || typeof value !== 'object') return found;
  for (const [key, entry] of Object.entries(value)) {
    found.add(key);
    keysDeep(entry, found);
  }
  return found;
}

function stripSnapshotCheckFields(value) {
  if (!value || typeof value !== 'object') return 0;
  let removed = 0;
  for (const [key, entry] of Object.entries(value)) {
    if (key === 'runtimeSnapshot' && entry && 'check' in entry) {
      delete entry.check;
      delete entry.mode;
      removed += 1;
    } else {
      removed += stripSnapshotCheckFields(entry);
    }
  }
  return removed;
}

test('a targeted timed run resolves against the check, rules and mode it started with', async () => {
  const world = routedTimedWorld();
  const started = await world.start();
  assert.equal(started.started, true);
  const snapshot = world.runManager.getActiveRuns(world.actor)[0].economyEvidence.runtimeSnapshot;
  assert.deepEqual(snapshot.check, startCheck(), 'the start snapshot carries the gathering check');
  assert.equal(snapshot.mode, 'routed');

  editCheckAfterStart(world.system);
  world.environment.tasks[0].resolutionMode = 'straight';
  const result = await world.mature();

  assert.equal(result.completed.length, 1);
  const history = world.runManager.getRunHistory(world.actor)[0];
  assert.equal(history.status, 'succeeded');
  assert.equal(history.checkResult.outcome, 'Iron');
});

test('a run whose snapshot predates the check fields resolves against the live check', async () => {
  const world = routedTimedWorld();
  await world.start();
  const removed = stripSnapshotCheckFields(world.actor.flags.fabricate.gatheringRuns);
  assert.equal(removed, 1, 'positive control: the stored snapshot lost its check fields');
  world.runManager.invalidateCache?.(world.actor);

  world.system.gatheringCraftingCheck.routed.dc = 30;
  await world.mature();

  assert.equal(world.runManager.getRunHistory(world.actor)[0].status, 'failed');
});

test('a run with no snapshot resolves against the live task and check', async () => {
  const world = routedTimedWorld();
  await world.runManager.createWaitingRun(
    world.actor,
    { craftingSystemId: 'system-a', environmentId: 'env-a', taskId: 'task-a' },
    { minutes: 1 }
  );
  world.system.gatheringCraftingCheck.routed.dc = 30;
  await world.mature();

  assert.equal(world.runManager.getRunHistory(world.actor)[0].status, 'failed');
});

test('a started run sends players no start snapshot', async () => {
  const world = routedTimedWorld();
  const started = await world.start();
  assert.ok(!keysDeep(started).has('runtimeSnapshot'), 'the start result carries no snapshot');
  const listing = await world.engine.listForActor({ viewer: playerViewer, actor: world.actor });
  assert.ok(!keysDeep(listing).has('runtimeSnapshot'), 'the player listing carries no snapshot');
});

test('a versioned manual run prompts and resolves with the check it started with', async () => {
  const world = routedTimedWorld({ timeRequirement: null });
  world.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async (_grant, context) => ({
      operationId: `${context.operation}-operation`,
      ...(context.operation === 'execute' && {
        resolvedCheckResult: { success: true, outcome: 'Iron', value: 18, data: {} },
      }),
    }),
  });
  const started = await world.engine.startVersionedRun({
    viewer: playerViewer,
    actor: world.actor,
    environmentId: 'env-a',
    taskId: 'task-a',
    executionGrant: { token: 'start' },
    requestId: 'request-start',
  });
  assert.equal(started.state, 'ready');
  assert.ok(!keysDeep(started).has('runtimeSnapshot'), 'the start result carries no snapshot');

  editCheckAfterStart(world.system);
  world.system.gatheringCraftingCheck.routed.rollFormula = '';
  world.environment.tasks[0].resolutionMode = 'straight';
  const descriptor = await world.engine.describeVersionedStageCheck({
    actor: world.actor,
    runId: started.runId,
    preparationGrant: { token: 'prepare' },
    requestId: 'request-prepare',
  });
  assert.equal(descriptor.required, true);
  assert.equal(descriptor.privateEvaluation.slot, 'routed');
  assert.deepEqual(descriptor.privateEvaluation.checkConfig, startCheck().routed);

  const result = await world.engine.executeVersionedStage({
    actor: world.actor,
    runId: started.runId,
    expectedRevision: started.run.runRevision,
    executionGrant: { token: 'execute' },
    requestId: 'request-execute',
  });
  assert.equal(result.success, true);
  assert.equal(result.checkResult.outcome, 'Iron');
});

test('a blind timed run keeps its start check in the GM-only secret and resolves with it', async () => {
  const task = {
    ...blindLibraryTask({ nodeMax: null }),
    resolutionMode: 'routed',
    resultGroups: [
      {
        id: 'group-a',
        name: 'Iron',
        results: [{ id: 'r-a', componentId: 'comp-ore', quantity: 1 }],
      },
    ],
  };
  const world = makeBlindWorld({
    tasks: [task],
    nodesEnabled: false,
    systemOverrides: { gatheringCraftingCheck: startCheck() },
  });
  const started = await world.start();
  assert.equal(started.started, true);
  assert.ok(!keysDeep(started).has('runtimeSnapshot'), 'the start result carries no snapshot');
  const secret = Object.values(world.blindRecords())[0];
  assert.deepEqual(secret.snapshot.check, startCheck());
  assert.equal(secret.snapshot.mode, 'routed');
  const flagKeys = keysDeep(world.actor.flags);
  assert.ok(
    !flagKeys.has('runtimeSnapshot') && !flagKeys.has('check'),
    'the actor flag holds no snapshot'
  );

  editCheckAfterStart(world.systems[0]);
  routedRoll(true);
  try {
    await world.mature();
  } finally {
    delete globalThis.Roll;
  }

  const history = world.runManager.getRunHistory(world.actor)[0];
  assert.equal(history.status, 'succeeded');
});

test('the snapshot reader upgrades an older snapshot and names the run mode', () => {
  const legacy = { task: { id: 'task-a', resolutionMode: 'routed' }, rules: {} };
  const upgraded = normalizeRunSnapshot(legacy);
  assert.equal(upgraded.check, null);
  assert.equal(upgraded.mode, 'routed');
  assert.equal(normalizeRunSnapshot(null), null);
  assert.equal(runResolutionMode(legacy), 'routed');
  assert.equal(runResolutionMode({ ...legacy, mode: 'straight' }), 'straight');
  assert.equal(runResolutionMode(null, { resolutionMode: 'd100' }), 'd100');
});
