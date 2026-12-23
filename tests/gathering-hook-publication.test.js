import test from 'node:test';
import assert from 'node:assert/strict';

import { GatheringHookPublisher } from '../src/systems/GatheringHookPublisher.js';
import { GATHERING_HOOKS } from '../src/config/hooks.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { GatheringLocationService } from '../src/systems/GatheringLocationService.js';
import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';
import { routedRoll, routedSystemCheck } from './helpers/gathering.js';

function recordingHooks() {
  const calls = [];
  return {
    calls,
    callAll: (name, payload) => calls.push({ name, payload }),
  };
}

const actor = { id: 'actor-1', uuid: 'Actor.actor-1', name: 'Gatherer', items: [] };
const gmViewer = { id: 'gm-1', isGM: true };
const playerViewer = { id: 'user-1', isGM: false };
const system = { id: 'system-a', name: 'Alchemy', features: {} };
const environment = { id: 'env-1', name: 'Whispering Woods', selectionMode: 'targeted' };
const task = { id: 'task-1', name: 'Harvest Moonpetal' };

// Mirrors the real runtime shapes the engine hands the publisher: createdResults from
// normalizeRunItems ({actorUuid,itemUuid,quantity} — no componentId), and usedTools as
// tool-breakage plan entries (componentId, itemRef, mode, broken, evidence).
function baseArgs(overrides = {}) {
  return {
    viewer: gmViewer,
    actor,
    system,
    environment,
    task,
    status: 'succeeded',
    run: {
      id: 'run-1',
      status: 'succeeded',
      userId: 'user-1',
      riskLevel: 'moderate',
      conditionSnapshot: { weather: 'rain', timeOfDay: 'dawn' },
    },
    createdResults: [{ actorUuid: 'Actor.actor-1', itemUuid: 'Item.x', quantity: 2 }],
    usedTools: [
      {
        componentId: 'pick',
        itemRef: { actorUuid: 'Actor.actor-1', itemUuid: 'Item.tool', quantity: 1 },
        mode: 'consume',
        broken: true,
        evidence: { roll: 5, threshold: 10 },
      },
    ],
    checkResult: {
      provider: 'd100',
      items: [{ itemUuid: 'Item.x', componentId: 'comp-1', quantity: 2 }],
      events: [{ id: 'evt-1', name: 'Wolf Pack', risk: 'high' }],
    },
    ...overrides,
  };
}

function completionOf(hooks) {
  return hooks.calls.find((c) => c.name === GATHERING_HOOKS.ATTEMPT_COMPLETED)?.payload;
}

test('publishes a completion hook with embedded gathering data on success', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks, nowWorldTime: () => 1234 });

  publisher.publishAttemptCompleted(baseArgs());

  const payload = completionOf(hooks);
  assert.ok(payload, 'completion hook fired');
  assert.equal(payload.hook, GATHERING_HOOKS.ATTEMPT_COMPLETED);
  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.status, 'succeeded');
  assert.equal(payload.initiatedBy, 'immediate');
  assert.equal(payload.worldTime, 1234);
  assert.equal(payload.userId, 'user-1');
  assert.equal(payload.actorUuid, 'Actor.actor-1');
  assert.equal(payload.actorName, 'Gatherer');
  assert.equal(payload.craftingSystemId, 'system-a');
  assert.equal(payload.environmentId, 'env-1');
  assert.equal(payload.taskId, 'task-1');
  assert.equal(payload.taskName, 'Harvest Moonpetal');
  assert.equal(payload.runId, 'run-1');
  assert.equal(payload.riskLevel, 'moderate');
  assert.deepEqual(payload.conditions, { weather: 'rain', timeOfDay: 'dawn' });
  assert.equal(payload.events.length, 1);
});

test('normalizes gathered items, recovering componentId from checkResult.items', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  publisher.publishAttemptCompleted(baseArgs());

  assert.deepEqual(completionOf(hooks).gatheredItems, [
    { actorUuid: 'Actor.actor-1', itemUuid: 'Item.x', componentId: 'comp-1', quantity: 2 },
  ]);
});

test('prefers a componentId already present on the created result', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  publisher.publishAttemptCompleted(
    baseArgs({
      createdResults: [
        { actorUuid: 'Actor.actor-1', itemUuid: 'Item.y', componentId: 'comp-own', quantity: 1 },
      ],
      checkResult: { events: [] },
    })
  );

  assert.equal(completionOf(hooks).gatheredItems[0].componentId, 'comp-own');
});

test('projects used tools to a public shape, dropping breakage internals', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  publisher.publishAttemptCompleted(baseArgs());

  // mode / evidence / itemRef must NOT leak to subscribers.
  assert.deepEqual(completionOf(hooks).usedTools, [
    { componentId: 'pick', actorUuid: 'Actor.actor-1', itemUuid: 'Item.tool', quantity: 1, broken: true },
  ]);
});

test('marks failure status and timed origin, and still surfaces tool breakage', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  publisher.publishAttemptCompleted(
    baseArgs({ status: 'failed', run: { id: 'run-2', status: 'failed' }, initiatedBy: 'timed' })
  );

  const payload = completionOf(hooks);
  assert.equal(payload.status, 'failed');
  assert.equal(payload.runStatus, 'failed');
  assert.equal(payload.initiatedBy, 'timed');
  assert.equal(payload.usedTools[0].broken, true);
});

test('degrades missing run fields to null', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  publisher.publishAttemptCompleted(baseArgs({ run: { id: 'run-3', status: 'succeeded' } }));

  const payload = completionOf(hooks);
  assert.equal(payload.userId, null);
  assert.equal(payload.riskLevel, null);
  assert.equal(payload.conditions, null);
});

test('tolerates an absent checkResult', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  publisher.publishAttemptCompleted(baseArgs({ checkResult: undefined }));

  const payload = completionOf(hooks);
  assert.deepEqual(payload.events, []);
  assert.equal(payload.checkResult, null);
  assert.equal(hooks.calls.filter((c) => c.name === GATHERING_HOOKS.EVENT_TRIGGERED).length, 0);
});

test('emits one event hook per triggered encounter, with attempt context', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  publisher.publishAttemptCompleted(
    baseArgs({
      checkResult: {
        events: [
          { id: 'evt-1', name: 'Wolf Pack' },
          { id: 'evt-2', name: 'Rockslide' },
        ],
      },
    })
  );

  const eventCalls = hooks.calls.filter((c) => c.name === GATHERING_HOOKS.EVENT_TRIGGERED);
  assert.equal(eventCalls.length, 2);
  assert.equal(eventCalls[0].payload.event.id, 'evt-1');
  assert.equal(eventCalls[0].payload.actorUuid, 'Actor.actor-1');
  assert.equal(eventCalls[0].payload.taskId, 'task-1');
  assert.equal(eventCalls[0].payload.runId, 'run-1');
  assert.equal(eventCalls[1].payload.event.id, 'evt-2');
});

test('redacts all detail (including checkResult) and skips event hooks for an opaque blind viewer', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  publisher.publishAttemptCompleted(baseArgs({ opaqueBlind: true }));

  const payload = completionOf(hooks);
  assert.equal(payload.taskId, null);
  assert.equal(payload.taskName, null);
  assert.equal(payload.gatheredItems, undefined);
  assert.equal(payload.usedTools, undefined);
  assert.equal(payload.events, undefined);
  // The leak class: checkResult carries items/events and must NOT pass through.
  assert.equal(payload.checkResult, undefined);
  assert.equal(hooks.calls.filter((c) => c.name === GATHERING_HOOKS.EVENT_TRIGGERED).length, 0);
});

test('payload is a serializable clone decoupled from source objects', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });
  const args = baseArgs();

  publisher.publishAttemptCompleted(args);
  args.checkResult.events[0].name = 'MUTATED';

  const payload = completionOf(hooks);
  assert.equal(payload.events[0].name, 'Wolf Pack');
  assert.doesNotThrow(() => JSON.stringify(payload));
});

test('swallows a throwing subscriber', () => {
  const hooks = {
    callAll: () => {
      throw new Error('subscriber blew up');
    },
  };
  const publisher = new GatheringHookPublisher({ hooks });
  assert.doesNotThrow(() => publisher.publishAttemptCompleted(baseArgs()));
});

test('swallows a payload that cannot be cloned', () => {
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });

  // A function is not structured-cloneable — building the payload would throw.
  assert.doesNotThrow(() =>
    publisher.publishAttemptCompleted(baseArgs({ checkResult: { events: [], notClonable: () => {} } }))
  );
});

test('is a no-op when no hooks object is available', () => {
  const publisher = new GatheringHookPublisher({ hooks: null });
  assert.doesNotThrow(() => publisher.publishAttemptCompleted(baseArgs()));
});

test('GatheringEngine._terminalStart drives the publisher with opaqueBlind + initiatedBy', async () => {
  const published = [];
  const engine = new GatheringEngine({
    hookPublisher: { publishAttemptCompleted: (args) => published.push(args) },
    // Allow the timed branch below to publish (the default GM check is false in tests).
    isPrimaryGM: () => true,
  });

  await engine._terminalStart({
    viewer: gmViewer,
    actor,
    system,
    environment,
    task,
    status: 'succeeded',
    run: { id: 'run-1', status: 'succeeded' },
    createdResults: [],
    usedTools: [],
    checkResult: { events: [] },
  });

  assert.equal(published.length, 1);
  assert.equal(published[0].initiatedBy, 'immediate');
  assert.equal(published[0].opaqueBlind, false);

  // Blind environment + non-GM viewer ⇒ opaque blind redaction signalled to publisher.
  published.length = 0;
  await engine._terminalStart({
    viewer: playerViewer,
    actor,
    system,
    environment: { ...environment, selectionMode: 'blind' },
    task,
    status: 'failed',
    run: { id: 'run-2', status: 'failed' },
    createdResults: [],
    usedTools: [],
    checkResult: { events: [] },
    initiatedBy: 'timed',
  });

  assert.equal(published.length, 1);
  assert.equal(published[0].opaqueBlind, true);
  assert.equal(published[0].initiatedBy, 'timed');
});

test('GatheringEngine._terminalStart does not redact for a GM viewer of a blind task', async () => {
  const published = [];
  const engine = new GatheringEngine({
    hookPublisher: { publishAttemptCompleted: (args) => published.push(args) },
  });

  await engine._terminalStart({
    viewer: gmViewer,
    actor,
    system,
    environment: { ...environment, selectionMode: 'blind' },
    task,
    status: 'succeeded',
    run: { id: 'run-1', status: 'succeeded' },
    createdResults: [],
    usedTools: [],
    checkResult: { events: [] },
  });

  assert.equal(published.length, 1);
  assert.equal(published[0].opaqueBlind, false);
});

test('GatheringEngine._terminalStart is a no-op without a publisher', async () => {
  const engine = new GatheringEngine({});
  await assert.doesNotReject(
    engine._terminalStart({
      viewer: gmViewer,
      actor,
      system,
      environment,
      task,
      status: 'succeeded',
      run: { id: 'run-1', status: 'succeeded' },
      createdResults: [],
      usedTools: [],
      checkResult: { events: [] },
    })
  );
});

// --- Real timed path through processWorldTime -------------------------------

class FakeActor {
  id = 'actor-1';
  uuid = 'Actor.actor-1';
  name = 'Gatherer';
  flags = { fabricate: {} };

  getFlag(namespace, key) {
    return this.flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this.flags[namespace] = this.flags[namespace] || {};
    this.flags[namespace][key] = structuredClone(value);
    return this;
  }
}

function timedEnvironment({ timed = true, selectionMode = 'targeted' } = {}) {
  return {
    id: 'env-a',
    craftingSystemId: 'system-a',
    name: 'Old Mine',
    enabled: true,
    selectionMode,
    sceneUuid: null,
    tasks: [
      {
        id: 'task-a',
        name: 'Gather Iron',
        enabled: true,
        resolutionMode: 'routed',
        toolIds: [],
        ...(timed && { timeRequirement: { minutes: 1 } }),
        resultGroups: [
          { id: 'group-a', name: 'Iron', results: [{ id: 'r-a', componentId: 'comp-a', quantity: 2 }] },
        ],
      },
    ],
  };
}

function makeTimedEngine({
  timedActor,
  runManager,
  hookPublisher,
  isPrimaryGM,
  resumeTimedRuns,
  timed = true,
  realms = null,
  selectionMode,
  getRunViewer,
}) {
  const environments = [timedEnvironment({ timed, selectionMode })];
  const systems = [
    {
      id: 'system-a',
      enabled: true,
      features: { gathering: true },
      components: [{ id: 'comp-a' }],
      gatheringCraftingCheck: routedSystemCheck(),
      ...(realms && { gatheringRealmSettings: { enabled: true } }),
    },
  ];
  return new GatheringEngine({
    ...realms,
    environmentStore: {
      list: () => environments,
      get: (id) => environments.find((e) => e.id === id) ?? null,
    },
    runManager,
    getSystems: () => systems,
    getSelectableActors: () => [timedActor],
    isActorSelectable: ({ actor: c }) => c?.id === timedActor.id || c?.uuid === timedActor.uuid,
    isGamePaused: () => false,
    isPrimaryGM,
    resumeTimedRuns,
    getRunViewer,
    hookPublisher,
    evaluator: {
      evaluateVisibility: async () => ({ visible: true, reasonCode: 'VISIBLE', diagnostic: null }),
      evaluateCheck: async () => ({ success: null, status: null, value: 10, diagnostic: null }),
    },
    sceneAccess: { canAttempt: () => ({ allowed: true }) },
    toolAvailability: { check: () => ({ available: true, missing: [], failedRequirements: [] }) },
    resultCreator: {
      plan: async () => [{ actorUuid: timedActor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
      create: async () => [{ actorUuid: timedActor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
    },
    toolBreakage: { plan: async () => [], apply: async () => [] },
    failureFeedback: { apply: async () => ({ delivered: true }) },
    localize: (key) => key,
  });
}

// Build a matured timed-run scenario and run it through the real
// `processWorldTime` path, returning the recorded hooks and the result.
async function runMaturedTimedAttempt({ isPrimaryGM, resumeTimedRuns = () => true, ...options }) {
  const timedActor = new FakeActor();
  const state = { worldTime: 1000 };
  const runManager = new GatheringRunManager({
    randomID: () => 'run-1',
    nowWorldTime: () => state.worldTime,
    getUserId: () => 'user-1',
    getActors: () => [timedActor],
  });
  await runManager.createWaitingRun(
    timedActor,
    { craftingSystemId: 'system-a', environmentId: 'env-a', taskId: 'task-a' },
    { minutes: 1 }
  );
  state.worldTime = 1060;

  const hooks = recordingHooks();
  const engine = makeTimedEngine({
    timedActor,
    runManager,
    hookPublisher: new GatheringHookPublisher({ hooks, nowWorldTime: () => state.worldTime }),
    isPrimaryGM,
    resumeTimedRuns,
    ...options,
  });

  routedRoll(true); // pass the routed dc 15 → 'Iron' tier routes to the matching group
  try {
    const result = await engine.processWorldTime(state.worldTime);
    return { hooks, result };
  } finally {
    delete globalThis.Roll;
  }
}

test('processWorldTime publishes the completion hook with initiatedBy: timed on the primary GM', async () => {
  const { hooks, result } = await runMaturedTimedAttempt({ isPrimaryGM: () => true });

  assert.equal(result.completed.length, 1);
  const payload = completionOf(hooks);
  assert.ok(payload, 'attemptCompleted fired from the real timed path');
  assert.equal(payload.initiatedBy, 'timed');
  assert.equal(payload.status, 'succeeded');
  assert.deepEqual(payload.gatheredItems, [
    { actorUuid: 'Actor.actor-1', itemUuid: 'Item.iron', componentId: null, quantity: 2 },
  ]);
  assert.equal(payload.realmIds, null, 'a run stored without realms cannot say where it was');
  assert.equal(payload.blind, false);
});

test('processWorldTime does not resolve or publish a timed completion on a non-primary-GM client', async () => {
  const { hooks, result } = await runMaturedTimedAttempt({
    isPrimaryGM: () => false,
    resumeTimedRuns: () => false,
  });

  // Previously the run completed on EVERY client and only the public hook was suppressed — so two
  // clients raced to write run flags, create the gathered items, burn tool durability and deplete
  // the node pool for one run.
  assert.equal(result.completed.length, 0, 'the run is left for the primary GM to resolve');
  assert.equal(result.processed.length, 0, 'no side effects are applied on this client');
  assert.equal(completionOf(hooks), undefined, 'and no public hook is published');
});

// --- Realms the attempt happened in ------------------------------------------

const REALMS = [
  { id: 'realm-wood', name: 'Blackwood', enabled: true, secret: false },
  { id: 'realm-hill', name: 'Grey Hills', enabled: true, secret: false },
  { id: 'realm-vale', name: 'Hidden Vale', enabled: true, secret: true },
];

/** A party holding the actor, its current realms set by override and moved by `moveTo`. */
function realmWorld(realmIds) {
  const party = {
    id: 'party-1',
    enabled: true,
    memberActorUuids: ['Actor.actor-1'],
    currentRealmOverride: { mode: 'manual', realmIds },
  };
  const partyStore = { get: () => party, findEnabledPartyForActor: () => party };
  const travelStore = { list: () => REALMS, get: () => ({ revealMode: 'manual', realms: REALMS }) };
  return {
    realms: {
      locationResolver: new GatheringLocationService({ partyStore, travelStore }),
      travelStore,
    },
    moveTo: (ids) => {
      party.currentRealmOverride = { mode: 'manual', realmIds: ids };
    },
  };
}

function realmRunManager(timedActor, state) {
  return new GatheringRunManager({
    randomID: () => 'run-1',
    nowWorldTime: () => state.worldTime,
    getUserId: () => 'user-1',
    getActors: () => [timedActor],
  });
}

async function immediateRealmIds(realmIds, viewer = gmViewer) {
  const timedActor = new FakeActor();
  const hooks = recordingHooks();
  const engine = makeTimedEngine({
    timedActor,
    runManager: realmRunManager(timedActor, { worldTime: 1000 }),
    hookPublisher: new GatheringHookPublisher({ hooks }),
    timed: false,
    realms: realmWorld(realmIds).realms,
  });
  routedRoll(true);
  try {
    await engine.startAttempt({
      viewer,
      actor: timedActor,
      environmentId: 'env-a',
      taskId: 'task-a',
    });
  } finally {
    delete globalThis.Roll;
  }
  return completionOf(hooks)?.realmIds;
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

test('the payload carries the run realms, null without them, and none for an opaque blind', () => {
  const realmsOf = (args) => {
    const hooks = recordingHooks();
    new GatheringHookPublisher({ hooks }).publishAttemptCompleted(baseArgs(args));
    return completionOf(hooks);
  };
  const run = { id: 'run-1', status: 'succeeded', realmIds: ['realm-wood'] };

  assert.deepEqual(realmsOf({ run }).realmIds, ['realm-wood']);
  assert.equal(realmsOf({}).realmIds, null);
  assert.equal(Object.hasOwn(realmsOf({ run, opaqueBlind: true }), 'realmIds'), false);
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

test('a timed blind attempt finishing on the GM client is marked blind for either viewer', async () => {
  const asGM = await runMaturedTimedAttempt({
    isPrimaryGM: () => true,
    selectionMode: 'blind',
    getRunViewer: () => gmViewer,
  });
  const gmPayload = completionOf(asGM.hooks);
  assert.equal(gmPayload.initiatedBy, 'timed');
  assert.equal(gmPayload.blind, true);
  assert.equal(gmPayload.taskId, 'task-a');

  const asPlayer = await runMaturedTimedAttempt({ isPrimaryGM: () => true, selectionMode: 'blind' });
  const playerPayload = completionOf(asPlayer.hooks);
  assert.equal(playerPayload.blind, true);
  assert.equal(playerPayload.taskId, null);
});
