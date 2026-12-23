import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { GatheringHookPublisher } from '../src/systems/GatheringHookPublisher.js';

import { routedRoll } from './helpers/gathering.js';
import {
  FakeActor,
  completionOf,
  gmViewer,
  makeTimedEngine,
  playerViewer,
  realmRunManager,
  realmWorld,
  recordingHooks,
  runMaturedTimedAttempt,
} from './helpers/gatheringAttemptHarness.js';

const actor = { id: 'actor-1', uuid: 'Actor.actor-1', name: 'Gatherer', items: [] };
const system = { id: 'system-a', name: 'Alchemy', features: {} };
const environment = { id: 'env-1', name: 'Whispering Woods', selectionMode: 'targeted' };
const task = { id: 'task-1', name: 'Harvest Moonpetal' };

async function immediateAttempt({ realmIds = [], viewer = gmViewer, ...options } = {}) {
  const timedActor = new FakeActor();
  const hooks = recordingHooks();
  const engine = makeTimedEngine({
    timedActor,
    runManager: realmRunManager(timedActor, { worldTime: 1000 }),
    hookPublisher: new GatheringHookPublisher({ hooks }),
    timed: false,
    realms: realmWorld(realmIds).realms,
    ...options,
  });
  routedRoll(true);
  try {
    const result = await engine.startAttempt({
      viewer,
      actor: timedActor,
      environmentId: 'env-a',
      taskId: 'task-a',
    });
    return { result, payload: completionOf(hooks) };
  } finally {
    delete globalThis.Roll;
  }
}

async function immediateRealmIds(realmIds, viewer = gmViewer) {
  return (await immediateAttempt({ realmIds, viewer })).payload?.realmIds;
}

test('an immediate attempt names the one realm the character was in', async () => {
  assert.deepEqual(await immediateRealmIds(['realm-wood']), ['realm-wood']);
});

test('an immediate attempt names every realm the character was in', async () => {
  assert.deepEqual(await immediateRealmIds(['realm-wood', 'realm-hill']), [
    'realm-wood',
    'realm-hill',
  ]);
});

test('an attempt made in no realm names an empty list', async () => {
  assert.deepEqual(await immediateRealmIds([]), []);
});

test('a player attempt leaves out a secret realm the player has not discovered', async () => {
  assert.deepEqual(await immediateRealmIds(['realm-wood', 'realm-vale'], playerViewer), [
    'realm-wood',
  ]);
  assert.deepEqual(await immediateRealmIds(['realm-wood', 'realm-vale'], gmViewer), [
    'realm-wood',
    'realm-vale',
  ]);
});

test('a timed attempt names the realms it began in, after the party has moved on', async () => {
  const timedActor = new FakeActor();
  const state = { worldTime: 1000 };
  const world = realmWorld(['realm-wood']);
  const hooks = recordingHooks();
  const engineWith = (runManager) =>
    makeTimedEngine({
      timedActor,
      runManager,
      hookPublisher: new GatheringHookPublisher({ hooks }),
      isPrimaryGM: () => true,
      resumeTimedRuns: () => true,
      realms: world.realms,
    });
  const started = await engineWith(realmRunManager(timedActor, state)).startAttempt({
    viewer: gmViewer,
    actor: timedActor,
    environmentId: 'env-a',
    taskId: 'task-a',
  });
  assert.equal(started.runStatus, 'waitingTime');

  world.moveTo(['realm-hill']);
  state.worldTime = 1060;
  routedRoll(true);
  try {
    // A fresh manager reads the run back from the actor flag, as a reload would.
    await engineWith(realmRunManager(timedActor, state)).processWorldTime(state.worldTime);
  } finally {
    delete globalThis.Roll;
  }

  const payload = completionOf(hooks);
  assert.equal(payload.initiatedBy, 'timed');
  assert.deepEqual(payload.realmIds, ['realm-wood']);
});

// --- Whether the attempt was blind ------------------------------------------

async function blindTerminalPayload(viewer) {
  const hooks = recordingHooks();
  const engine = new GatheringEngine({ hookPublisher: new GatheringHookPublisher({ hooks }) });
  await engine._terminalStart({
    viewer,
    actor,
    system,
    environment: { ...environment, selectionMode: 'blind' },
    task,
    status: 'succeeded',
    run: { id: 'run-1', status: 'succeeded', realmIds: [] },
    createdResults: [],
    usedTools: [],
    checkResult: { events: [] },
  });
  return completionOf(hooks);
}

test('a GM viewer of a blind attempt sees it in full, marked blind', async () => {
  const payload = await blindTerminalPayload(gmViewer);
  assert.equal(payload.blind, true);
  assert.equal(payload.taskId, 'task-1');
});

test('a player viewer of a blind attempt sees it redacted, marked blind', async () => {
  const payload = await blindTerminalPayload(playerViewer);
  assert.equal(payload.blind, true);
  assert.equal(payload.taskId, null);
});

test('a timed attempt in an environment turned blind mid-run is marked blind for either viewer', async () => {
  const asGM = await runMaturedTimedAttempt({
    isPrimaryGM: () => true,
    selectionMode: 'blind',
    getRunViewer: () => gmViewer,
  });
  const gmPayload = completionOf(asGM.hooks);
  assert.equal(gmPayload.initiatedBy, 'timed');
  assert.equal(gmPayload.blind, true);
  assert.equal(gmPayload.taskId, 'task-a');

  const asPlayer = await runMaturedTimedAttempt({
    isPrimaryGM: () => true,
    selectionMode: 'blind',
  });
  const playerPayload = completionOf(asPlayer.hooks);
  assert.equal(playerPayload.blind, true);
  assert.equal(playerPayload.taskId, null);
});

/** A player's run started blind, under the `blind:` marker, in an environment since turned
 * targeted; the GM-owned store still holds its real task. */
function startedBlindRun(options = {}) {
  return runMaturedTimedAttempt({
    isPrimaryGM: () => true,
    runTaskId: 'blind:env-a',
    blindRunStore: { get: () => ({ taskId: 'task-a', snapshot: null }), release: async () => null },
    ...options,
  });
}

test('a timed run started blind stays blind, and redacted for a player, after a switch to targeted', async () => {
  const playerPayload = completionOf((await startedBlindRun()).hooks);
  assert.equal(playerPayload.blind, true);
  assert.equal(playerPayload.taskId, null);
  assert.equal(Object.hasOwn(playerPayload, 'gatheredItems'), false);

  const gmPayload = completionOf((await startedBlindRun({ getRunViewer: () => gmViewer })).hooks);
  assert.equal(gmPayload.blind, true);
  assert.equal(gmPayload.taskId, 'task-a');
});

// --- A realm reading that throws, or is switched off -------------------------

const throwingResolver = {
  buildCurrentRealmContext: () => {
    throw new Error('region hit test failed');
  },
};

test('an immediate attempt whose realm reading throws still resolves, with realmIds null', async () => {
  const { result, payload } = await immediateAttempt({
    locationResolver: throwingResolver,
  });
  assert.equal(result.state, 'succeeded');
  assert.equal(payload.realmIds, null);
});

test('a timed start whose realm reading throws still starts, storing no realms', async () => {
  const timedActor = new FakeActor();
  const runManager = realmRunManager(timedActor, { worldTime: 1000 });
  const engine = makeTimedEngine({
    timedActor,
    runManager,
    realms: { ...realmWorld([]).realms, locationResolver: throwingResolver },
  });
  const started = await engine.startAttempt({
    viewer: gmViewer,
    actor: timedActor,
    environmentId: 'env-a',
    taskId: 'task-a',
  });
  assert.equal(started.runStatus, 'waitingTime');
  assert.equal(Object.hasOwn(runManager.getActiveRuns(timedActor)[0], 'realmIds'), false);
});

test('a maturing run never reads the realms again, so a throwing reading cannot wedge it', async () => {
  const timedActor = new FakeActor();
  const state = { worldTime: 1000 };
  const world = realmWorld(['realm-wood']);
  const hooks = recordingHooks();
  const engineWith = (realms) =>
    makeTimedEngine({
      timedActor,
      runManager: realmRunManager(timedActor, state),
      hookPublisher: new GatheringHookPublisher({ hooks }),
      isPrimaryGM: () => true,
      resumeTimedRuns: () => true,
      realms,
    });
  await engineWith(world.realms).startAttempt({
    viewer: gmViewer,
    actor: timedActor,
    environmentId: 'env-a',
    taskId: 'task-a',
  });
  state.worldTime = 1060;
  let reads = 0;
  const countingThrower = {
    buildCurrentRealmContext: () => {
      reads += 1;
      throw new Error('region hit test failed');
    },
  };
  routedRoll(true);
  try {
    const engine = engineWith({ ...world.realms, locationResolver: countingThrower });
    const result = await engine.processWorldTime(state.worldTime);
    assert.equal(result.completed.length, 1);
  } finally {
    delete globalThis.Roll;
  }
  assert.equal(reads, 0);
  assert.deepEqual(completionOf(hooks).realmIds, ['realm-wood']);
});

test('an attempt in a system with realms switched off names an empty list', async () => {
  const { payload } = await immediateAttempt({ realmIds: ['realm-wood'], realmsEnabled: false });
  assert.deepEqual(payload.realmIds, []);
});

test('a player whose only realms are undiscovered secrets gets an empty list, not null', async () => {
  assert.deepEqual(await immediateRealmIds(['realm-vale'], playerViewer), []);
});

// --- Versioned starts ---------------------------------------------------------

for (const [label, timed, status] of [
  ['waiting', true, 'waitingTime'],
  ['ready', false, 'inProgress'],
]) {
  test(`a versioned ${label} start stores the realms on its run`, async () => {
    const timedActor = new FakeActor();
    const runManager = realmRunManager(timedActor, { worldTime: 1000 });
    const engine = makeTimedEngine({
      timedActor,
      runManager,
      timed,
      realms: realmWorld(['realm-wood']).realms,
    }).installVersionedRunAuthority({
      consumeExecutionGrant: async () => ({ operationId: `start-${label}` }),
    });
    const started = await engine.startVersionedRun({
      viewer: gmViewer,
      actor: timedActor,
      environmentId: 'env-a',
      taskId: 'task-a',
      executionGrant: { token: 'start' },
      requestId: `request-${label}`,
    });
    assert.equal(started.success, true);
    const [run] = runManager.getActiveRuns(timedActor);
    assert.equal(run.status, status);
    assert.deepEqual(run.realmIds, ['realm-wood']);
  });
}
