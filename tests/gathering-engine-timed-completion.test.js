import test from 'node:test';
import assert from 'node:assert/strict';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';
import {
  evaluatePreparedRunCheck,
  postCheckRollHandoff
} from '../src/systems/checkRoll.js';
import {
  createGatheringJournalRunOperations,
  createJournalRunCommandService,
  installGatheringJournalRunAuthority
} from '../src/systems/journalRunCommands.js';
import { SETTING_KEYS } from '../src/config/settings.js';
import { fakeEnvironmentStore } from './helpers/fakeEnvironmentStore.js';
import { routedRoll, routedSystemCheck, UPGRADED_WORLD } from './helpers/gathering.js';

const viewer = { id: 'user-1', isGM: false };

class FakeActor {
  constructor({ id = 'actor-1', uuid = 'Actor.actor-1', name = 'Gatherer' } = {}) {
    this.id = id;
    this.uuid = uuid;
    this.name = name;
    this.flags = { fabricate: {} };
  }

  getFlag(namespace, key) {
    return this.flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this.flags[namespace] = this.flags[namespace] || {};
    this.flags[namespace][key] = JSON.parse(JSON.stringify(value));
    return this;
  }
}

const actor = new FakeActor();

function resetActor() {
  actor.flags = { fabricate: {} };
  return actor;
}

function makeRunManager({ actors = [actor], now = () => 1000, ids = ['run-1'] } = {}) {
  let id = 0;
  return new GatheringRunManager({
    randomID: () => ids[id++] ?? `run-${id}`,
    nowWorldTime: now,
    getUserId: () => viewer.id,
    getActors: () => actors
  });
}

function timedTask(overrides = {}) {
  return {
    id: 'task-a',
    name: 'Gather Iron',
    enabled: true,
    resolutionMode: 'routed',
    toolIds: [],
    timeRequirement: { minutes: 1 },
    resultGroups: [{
      id: 'group-a',
      name: 'Iron', checkOutcomeIds: ['tier-Iron'],
      results: [{ id: 'result-a', resultRowId: 'group-a:result-a:0', componentId: 'comp-a', quantity: 2 }]
    }],
    ...overrides
  };
}


const LIBRARY_TOOLS = [
  { id: 'tool-pick', componentId: 'pick', enabled: true },
  { id: 'tool-sickle', componentId: 'silver-sickle', enabled: true }
];

function environment(task = timedTask(), overrides = {}) {
  const env = {
    id: 'env-a',
    craftingSystemId: 'system-a',
    name: 'Old Mine',
    enabled: true,
    selectionMode: 'targeted',
    sceneUuid: null,
    tasks: [task],
    ...overrides
  };
  Object.defineProperty(env, '__libraryTools', {
    value: new Map(LIBRARY_TOOLS.map(t => [t.id, t])),
    enumerable: false,
    configurable: true
  });
  return env;
}

function system(overrides = {}) {
  return {
    id: 'system-a',
    enabled: true,
    features: { gathering: true },
    components: [{ id: 'comp-a', difficulty: 1 }],
    // Include a failure tier so a below-success roll resolves to a genuine failure: routed
    // gathering now clamps a below-lowest relative roll to the closest tier, so a success-only
    // check would clamp a miss up to success.
    gatheringCraftingCheck: routedSystemCheck({ failureTierName: 'Barren' }),
    ...overrides
  };
}

function makeEngine({
  runManager,
  actingActor = actor,
  environments = [environment()],
  systems = [system()],
  createdResults = [],
  plannedResults = createdResults,
  usedTools = [],
  calls = {},
  getRunViewer = null,
  richState = null,
  eventSceneTrigger = null,
  hookPublisher = null,
  isPrimaryGM = null,
  versionedRunAuthority = null,
  onCreateResults = null,
  gamePaused = false
} = {}) {
  calls.evaluateCheck = [];
  calls.planResults = [];
  calls.createResults = [];
  calls.planTools = [];
  calls.applyTools = [];
  calls.failureFeedback = [];

  const engine = new GatheringEngine({
    environmentStore: {
      list: () => environments,
      get: (environmentId) => environments.find(entry => entry.id === environmentId) ?? null
    },
    runManager,
    richState,
    getSystems: () => systems,
    getSelectableActors: () => [actingActor],
    isActorSelectable: ({ actor: candidate }) => candidate?.id === actingActor.id || candidate?.uuid === actingActor.uuid,
    isGamePaused: () => gamePaused,
    getRunViewer,
    evaluator: {
      evaluateVisibility: async () => ({ visible: true, reasonCode: 'VISIBLE', diagnostic: null }),
      evaluateCheck: async (payload) => {
        calls.evaluateCheck.push(payload);
        return { success: null, status: null, value: 10, reasonCode: 'CHECK_VALUE', diagnostic: null };
      }
    },
    sceneAccess: { canAttempt: () => ({ allowed: true }) },
    toolAvailability: { check: () => ({ available: true, missing: [], failedRequirements: [] }) },
    resultResolver: {
      resolveProgressive: async (payload) => ({
        status: 'succeeded',
        resultGroups: [payload.task.resultGroups[0]],
        checkResult: payload.checkResult
      })
    },
    resultCreator: {
      plan: async (payload) => {
        calls.planResults.push(payload);
        return plannedResults;
      },
      create: async (payload) => {
        calls.createResults.push(payload);
        await onCreateResults?.(payload);
        return createdResults;
      }
    },
    toolBreakage: {
      plan: async (payload) => {
        calls.planTools.push(payload);
        return usedTools;
      },
      apply: async (payload) => {
        calls.applyTools.push(payload);
        return usedTools;
      }
    },
    failureFeedback: {
      apply: async (payload) => {
        calls.failureFeedback.push(payload);
        return { delivered: true };
      }
    },
    eventSceneTrigger,
    hookPublisher,
    ...(isPrimaryGM ? { isPrimaryGM } : {}),
    localize: (key, data) => data ? `${key}:${JSON.stringify(data)}` : key
  });
  if (versionedRunAuthority) engine.installVersionedRunAuthority(versionedRunAuthority);
  return engine;
}

// A timed library task in nodes economy mode.
function nodesLibraryTask(overrides = {}) {
  return {
    id: 'task-a',
    name: 'Gather Iron',
    enabled: true,
    timeRequirement: { minutes: 1 },
    dropRows: [{ id: 'row-a', componentId: 'comp-a', quantity: 2, dropRate: 100, enabled: true }],
    nodes: { enabled: true, max: 3, current: 3, depletionTiming: 'onSuccess', respawn: { policy: 'manual' } },
    ...overrides
  };
}

// Build a real GatheringRichStateService in nodes economy mode, backed by the supplied environments
// so its node-state writes mutate the same env objects the engine reads at maturity.
function makeNodesRichState(environments, { tasks = [nodesLibraryTask()], events = [], rules = null, rollD100 = () => 1 } = {}) {
  const system = { economy: { mode: 'nodes' }, tasks, events };
  if (rules) system.rules = rules;
  const settings = new Map([[SETTING_KEYS.GATHERING_CONFIG, { systems: { 'system-a': system } }], UPGRADED_WORLD]);
  return new GatheringRichStateService({
    getSetting: key => settings.get(key),
    setSetting: async (key, value) => { settings.set(key, value); return value; },
    settingKey: SETTING_KEYS.GATHERING_CONFIG,
    environmentStore: fakeEnvironmentStore(environments),
    rollD100,
    hooks: { callAll: () => {} }
  });
}

async function createWaitingRun(runManager, runActor = actor, data = {}) {
  return runManager.createWaitingRun(runActor, {
    craftingSystemId: 'system-a',
    environmentId: 'env-a',
    taskId: 'task-a',
    ...data
  }, { minutes: 1 });
}

test('processWorldTime completes matured waitingTime run as succeeded and moves active to history', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const createdResults = [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2, name: null, img: null }];
  await createWaitingRun(runManager);
  worldTime = 1060;
  const calls = {};
  routedRoll(true);
  try {
    const engine = makeEngine({ runManager, createdResults, calls });

    const result = await engine.processWorldTime(worldTime);

    assert.equal(result.completed.length, 1);
    assert.equal(result.completed[0].state, 'succeeded');
    assert.deepEqual(runManager.getActiveRuns(actor), []);
    const history = runManager.getRunHistory(actor);
    assert.equal(history.length, 1);
    assert.equal(history[0].status, 'succeeded');
    assert.deepEqual(history[0].createdResults, createdResults);
    assert.equal(history[0].checkResult.outcome, 'Iron');
    assert.equal(history[0].checkResult.success, true);
    assert.equal(calls.createResults.length, 1);
  } finally {
    delete globalThis.Roll;
  }
});

test('processWorldTime resolves a matured straight task without a check or d100 yield', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const task = timedTask({
    resolutionMode: 'straight',
    dropRows: [{ id: 'inactive-drop', componentId: 'comp-a', quantity: 99, dropRate: 100 }]
  });
  const createdResults = [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2, name: null, img: null }];
  await createWaitingRun(runManager);
  worldTime = 1060;
  const calls = {};
  const engine = makeEngine({
    runManager,
    environments: [environment(task)],
    createdResults,
    calls
  });

  const result = await engine.processWorldTime(worldTime);

  assert.equal(result.completed.length, 1);
  assert.equal(result.completed[0].state, 'succeeded');
  assert.deepEqual(calls.evaluateCheck, []);
  assert.deepEqual(calls.createResults[0].resultGroups, task.resultGroups);
  assert.deepEqual(runManager.getRunHistory(actor)[0].createdResults, createdResults);
  assert.equal(runManager.getRunHistory(actor)[0].checkResult, undefined);
});

test('lifecycle-v1 gathering start routes through authority and defaults to a manual run', async () => {
  resetActor();
  const runManager = makeRunManager();
  const task = timedTask({ resolutionMode: 'straight' });
  const routedStarts = [];
  const grantContexts = [];
  const engine = makeEngine({
    runManager,
    environments: [environment(task)],
    richState: {
      evaluateStart: async () => ({ blockedReasons: [], evidence: {} }),
      commitAcceptedAttempt: async () => ({ stamina: { spent: 2 } })
    },
    versionedRunAuthority: {
      requestStart: async (payload) => {
        routedStarts.push(payload);
        return { success: true, relayed: true };
      },
      consumeExecutionGrant: async (_grant, context) => {
        grantContexts.push(context);
        return { operationId: 'start-operation' };
      }
    }
  });

  const routed = await engine.requestStart({
    viewer,
    actor,
    environmentId: 'env-a',
    taskId: 'task-a',
    lifecycleVersion: 1
  });
  assert.equal(routed.relayed, true);
  assert.equal(routedStarts[0].completionMode, 'manual');
  assert.deepEqual(runManager.getActiveRuns(actor), []);

  const unsupported = await engine.requestStart({
    actor,
    environmentId: 'env-a',
    taskId: 'task-a',
    lifecycleVersion: 2
  });
  const bypassed = await engine.startAttempt(
    {
      actor,
      environmentId: 'env-a',
      taskId: 'task-a',
      lifecycleVersion: 1
    },
    { operationId: 'forged-operation', completionMode: 'manual' }
  );
  assert.equal(unsupported.success, false);
  assert.equal(bypassed.success, false);
  assert.equal(bypassed.code, 'AUTHORITY_UNAVAILABLE');
  assert.deepEqual(runManager.getActiveRuns(actor), []);

  const invalidCompletion = await engine.startVersionedRun({
    actor,
    environmentId: 'env-a',
    taskId: 'task-a',
    completionMode: 'whenever',
    executionGrant: { token: 'invalid-start' },
    requestId: 'request-invalid-start'
  });
  assert.equal(invalidCompletion.code, 'INVALID_COMPLETION_MODE');
  assert.deepEqual(runManager.getActiveRuns(actor), []);

  const started = await engine.startVersionedRun({
    viewer,
    actor,
    environmentId: 'env-a',
    taskId: 'task-a',
    executionGrant: { token: 'start' },
    requestId: 'request-start'
  });
  const active = runManager.getActiveRuns(actor)[0];
  assert.equal(started.success, true);
  assert.equal(active.lifecycleVersion, 1);
  assert.equal(active.completionMode, 'manual');
  assert.equal(active.runRevision, 1);
  assert.equal(active.executionJournal.status, 'committed');
  assert.deepEqual(
    active.executionJournal.effects.map(effect => [effect.effectId, effect.phase]),
    [['economy', 'applied']]
  );
  assert.deepEqual(active.executionJournal.effects[0].receipt, { stamina: { spent: 2 } });
  assert.equal(grantContexts[0].operation, 'start');

  const repeated = await engine.startVersionedRun({
    viewer,
    actor,
    environmentId: 'env-a',
    taskId: 'task-a',
    executionGrant: { token: 'start-retry' },
    requestId: 'request-start'
  });
  assert.equal(repeated.success, true);
  assert.equal(repeated.runId, started.runId);
  assert.equal(runManager.getActiveRuns(actor).length, 1);
});

test('lifecycle-v1 gathering without a time gate waits ready for manual collection', async () => {
  resetActor();
  const runManager = makeRunManager();
  const task = timedTask({ resolutionMode: 'straight', timeRequirement: null });
  const calls = {};
  const engine = makeEngine({
    runManager,
    environments: [environment(task)],
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
    calls,
    getRunViewer: async () => viewer,
    versionedRunAuthority: {
      consumeExecutionGrant: async (_grant, context) => ({
        operationId: `${context.operation}-operation`
      })
    }
  });

  const started = await engine.startVersionedRun({
    viewer,
    actor,
    environmentId: 'env-a',
    taskId: 'task-a',
    executionGrant: { token: 'start' },
    requestId: 'request-start'
  });
  assert.equal(started.state, 'ready');
  assert.equal(runManager.getActiveRuns(actor)[0].status, 'inProgress');
  assert.deepEqual(calls.createResults, []);

  const collected = await engine.executeVersionedStage({
    actor,
    runId: started.runId,
    expectedRevision: started.run.runRevision,
    executionGrant: { token: 'collect' },
    requestId: 'request-collect'
  });
  assert.equal(collected.success, true);
  assert.equal(calls.createResults.length, 1);
});

test('versioned gathering starts retain recovery after an economy mutation loses acknowledgement', async () => {
  for (const timeRequirement of [null, { minutes: 1 }]) {
    resetActor();
    const runManager = makeRunManager();
    const task = timedTask({ resolutionMode: 'straight', timeRequirement });
    let economyMutations = 0;
    const engine = makeEngine({
      runManager,
      environments: [environment(task)],
      richState: {
        evaluateStart: async () => ({ blockedReasons: [], evidence: {} }),
        commitAcceptedAttempt: async () => {
          economyMutations += 1;
          throw new Error('lost economy acknowledgement');
        }
      },
      versionedRunAuthority: {
        consumeExecutionGrant: async () => ({ operationId: 'start-operation' })
      }
    });
    const request = {
      viewer,
      actor,
      environmentId: 'env-a',
      taskId: 'task-a',
      executionGrant: { token: 'start' },
      requestId: 'request-start'
    };

    await assert.rejects(
      () => engine.startVersionedRun(request),
      error => error?.code === 'RECOVERY_REQUIRED'
    );
    await assert.rejects(
      () => engine.startVersionedRun(request),
      error => error?.code === 'RECOVERY_REQUIRED'
    );

    const active = runManager.getActiveRuns(actor);
    assert.equal(active.length, 1, JSON.stringify(timeRequirement));
    assert.equal(active[0].executionJournal.status, 'recoveryRequired');
    assert.equal(active[0].executionJournal.effects.at(-1).phase, 'applying');
    assert.equal(economyMutations, 1);
  }
});

test('versioned blind start journals a mutation with lost acknowledgement and never reserves twice', async () => {
  resetActor();
  const runManager = makeRunManager();
  const task = timedTask({ resolutionMode: 'straight' });
  let reserveMutations = 0;
  const records = new Map();
  const engine = makeEngine({
    runManager,
    environments: [environment(task, { selectionMode: 'blind' })],
    versionedRunAuthority: {
      consumeExecutionGrant: async () => ({ operationId: 'blind-start-operation' })
    }
  });
  engine.installBlindRunStore({
    store: {
      canWrite: () => true,
      reservedUnits: () => 0,
      get: runId => records.get(runId) ?? null,
      reserve: async ({ runId, ...record }) => {
        reserveMutations += 1;
        records.set(runId, { runId, ...record });
        throw new Error('lost blind-store acknowledgement');
      }
    }
  });
  const request = {
    viewer,
    actor,
    environmentId: 'env-a',
    executionGrant: { token: 'start' },
    requestId: 'request-blind-start'
  };

  await assert.rejects(
    () => engine.startVersionedRun(request),
    error => error?.code === 'RECOVERY_REQUIRED'
  );
  await assert.rejects(
    () => engine.startVersionedRun(request),
    error => error?.code === 'RECOVERY_REQUIRED'
  );

  const active = runManager.getActiveRuns(actor);
  assert.equal(active.length, 1);
  assert.equal(active[0].executionJournal.status, 'recoveryRequired');
  assert.equal(active[0].executionJournal.effects[0].effectId, 'blind');
  assert.equal(active[0].executionJournal.effects[0].phase, 'applying');
  assert.equal(reserveMutations, 1);
});

test('manual versioned collection terminally cancels deleted task and environment references', async () => {
  for (const missing of ['task', 'environment']) {
    resetActor();
    let worldTime = 1000;
    const runManager = makeRunManager({ now: () => worldTime });
    const active = await createWaitingRun(runManager, actor, {
      lifecycleVersion: 1,
      completionMode: 'manual'
    });
    worldTime = 1060;
    const engine = makeEngine({
      runManager,
      environments:
        missing === 'environment' ? [] : [environment(timedTask({ id: 'replacement-task' }))],
      versionedRunAuthority: {
        consumeExecutionGrant: async () => ({ operationId: `cancel-${missing}` })
      }
    });

    const cancelled = await engine.executeVersionedStage({
      actor,
      runId: active.id,
      expectedRevision: active.runRevision,
      executionGrant: { token: `cancel-${missing}` },
      requestId: `request-cancel-${missing}`
    });

    assert.equal(cancelled.success, true, missing);
    assert.equal(cancelled.state, 'cancelled', missing);
    assert.deepEqual(runManager.getActiveRuns(actor), [], missing);
    const history = runManager.getRunHistory(actor);
    assert.equal(history.length, 1, missing);
    assert.equal(history[0].status, 'cancelled', missing);
    assert.equal(history[0].executionJournal.status, 'committed', missing);
    assert.ok(history[0].executionJournal.effects.every(effect => effect.phase === 'applied'));

    const repeated = await engine.executeVersionedStage({
      actor,
      runId: active.id,
      expectedRevision: active.runRevision,
      executionGrant: { token: `cancel-${missing}-retry` },
      requestId: `request-cancel-${missing}`
    });
    assert.equal(repeated.success, true, missing);
    assert.equal(repeated.state, 'cancelled', missing);
    assert.equal(runManager.getRunHistory(actor).length, 1, missing);

    await assert.rejects(
      () => engine.executeVersionedStage({
        actor,
        runId: active.id,
        expectedRevision: active.runRevision,
        executionGrant: { token: `repeat-${missing}` },
        requestId: `request-repeat-${missing}`
      }),
      error => error?.code === 'RUN_NOT_FOUND'
    );
    assert.equal(runManager.getRunHistory(actor).length, 1, missing);
  }
});

test('journal command preflight lets authoritative cleanup settle stale and invalid check runs once', async () => {
  for (const scenario of ['missing-environment', 'missing-task', 'invalid-config']) {
    resetActor();
    let worldTime = 1000;
    const runManager = makeRunManager({ now: () => worldTime });
    const active = await createWaitingRun(runManager, actor, {
      lifecycleVersion: 1,
      completionMode: 'manual'
    });
    worldTime = 1060;
    const invalidTask = timedTask({
      resultGroups: [{
        id: 'group-a',
        name: 'Iron', checkOutcomeIds: ['tier-Iron'],
        results: [{ id: 'result-a', componentId: 'comp-a', quantity: NaN }]
      }]
    });
    const environments =
      scenario === 'missing-environment'
        ? []
        : scenario === 'missing-task'
          ? [environment(timedTask({ id: 'replacement-task' }))]
          : [environment(invalidTask)];
    const calls = {};
    const engine = makeEngine({ runManager, environments, calls });
    const grantBindings = new WeakMap();
    let prepareTokens = 0;
    let promptCalls = 0;
    let evaluationCalls = 0;
    const serviceRef = { current: null };
    const authority = {
      availability: () => ({ available: true, reason: null }),
      run: async (request, handler) => handler({
        createExecutionGrant: (binding) => {
          const grant = {};
          grantBindings.set(grant, {
            ...binding,
            requestId: request.requestId,
            senderId: request.senderId
          });
          return grant;
        },
        issuePrepareToken: () => {
          prepareTokens += 1;
          return 'unexpected-prepare-token';
        },
        consumePrepareToken: () => null,
        releasePrepareToken: () => true
      }),
      consumeExecutionGrant: (grant, expected) => {
        const binding = grantBindings.get(grant);
        if (!binding || binding.operation !== expected.operation) return null;
        return structuredClone(binding.trustedContext ?? {});
      }
    };
    const operations = createGatheringJournalRunOperations({
      engine,
      runManager,
      getService: () => serviceRef.current,
      getUser: () => viewer
    });
    let requestSequence = 0;
    const gm = { id: 'gm', isGM: true };
    const service = createJournalRunCommandService({
      authority,
      operations: { gathering: operations },
      currentUser: () => gm,
      activeGM: () => gm,
      getUser: () => gm,
      resolveUuid: async uuid => uuid === actor.uuid ? actor : null,
      emit: () => {},
      randomId: () => `gathering-command-${++requestSequence}`,
      promptCheck: async () => {
        promptCalls += 1;
        return { confirmed: true };
      }
    });
    serviceRef.current = service;
    installGatheringJournalRunAuthority({
      engine,
      service,
      evaluatePreparedRunCheck: () => {
        evaluationCalls += 1;
        return { engineEvaluated: true };
      }
    });
    const command = {
      actorUuid: actor.uuid,
      runType: 'gathering',
      runId: active.id,
      expectedRevision: active.runRevision,
      action: 'execute',
      payload: { trigger: 'manual' }
    };

    const first = await service.executeJournalRunCommand(command);
    const settledFlags = structuredClone(actor.flags);
    const repeated = await service.executeJournalRunCommand(command);

    assert.equal(prepareTokens, 0, scenario);
    assert.equal(promptCalls, 0, scenario);
    assert.equal(evaluationCalls, 0, scenario);
    assert.deepEqual(calls.evaluateCheck, [], scenario);
    assert.deepEqual(runManager.getActiveRuns(actor), [], scenario);
    assert.deepEqual(actor.flags, settledFlags, scenario);
    assert.equal(repeated.success, false, scenario);
    if (scenario === 'invalid-config') {
      assert.equal(first.success, false, scenario);
      const [closed, ...more] = runManager.getRunHistory(actor);
      assert.deepEqual(more, [], scenario);
      assert.equal(closed.status, 'cancelled', scenario);
      assert.equal(closed.executionJournal.status, 'committed', scenario);
      assert.equal(closed.executionJournal.intent.status, 'cleared', scenario);
      assert.equal(repeated.reason, 'stale-run', scenario);
    } else {
      assert.equal(first.success, true, `${scenario}: ${JSON.stringify(first)}`);
      assert.equal(first.status, 'cancelled', scenario);
      const history = runManager.getRunHistory(actor);
      assert.equal(history.length, 1, scenario);
      assert.equal(history[0].status, 'cancelled', scenario);
      assert.equal(history[0].executionJournal.status, 'committed', scenario);
      assert.equal(repeated.reason, 'stale-run', scenario);
    }
  }
});

test('a versioned run with an invalid resumed configuration closes once to a cleared history entry', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const active = await createWaitingRun(runManager, actor, {
    lifecycleVersion: 1,
    completionMode: 'manual'
  });
  worldTime = 1060;
  const invalidTask = timedTask({
    resolutionMode: 'straight',
    resultGroups: [{
      id: 'group-a',
      name: 'Iron', checkOutcomeIds: ['tier-Iron'],
      results: [{ id: 'result-a', componentId: 'comp-a', quantity: NaN }]
    }]
  });
  const engine = makeEngine({
    runManager,
    environments: [environment(invalidTask)],
    versionedRunAuthority: {
      consumeExecutionGrant: async () => ({ operationId: 'clear-invalid' })
    }
  });

  const cleared = await engine.executeVersionedStage({
    actor,
    runId: active.id,
    expectedRevision: active.runRevision,
    executionGrant: { token: 'clear-invalid' },
    requestId: 'request-clear-invalid'
  });

  assert.equal(cleared.success, false);
  assert.equal(cleared.state, 'cleared');
  assert.deepEqual(runManager.getActiveRuns(actor), []);
  const [closed, ...more] = runManager.getRunHistory(actor);
  assert.deepEqual(more, []);
  assert.equal(closed.id, active.id);
  assert.equal(closed.status, 'cancelled');
  const journal = closed.executionJournal;
  assert.equal(journal.status, 'committed');
  assert.deepEqual([journal.intent.status, journal.intent.reason], ['cleared', 'misconfigured']);
  assert.deepEqual(journal.effects.map(effect => effect.kind), ['releaseGatheringReservation']);
});

test('a versioned blind run refused at its finish keeps its closed entry flagged for recovery when the release acknowledgement is lost', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const task = timedTask({ resolutionMode: 'straight' });
  const records = new Map();
  let releaseMutations = 0;
  const engine = makeEngine({
    runManager,
    environments: [environment(task, { selectionMode: 'blind' })],
    versionedRunAuthority: {
      consumeExecutionGrant: async (_grant, context) => ({
        operationId: context.operation === 'start' ? 'blind-start' : 'blind-cleanup'
      })
    }
  });
  engine.installBlindRunStore({
    store: {
      canWrite: () => true,
      reservedUnits: () => 0,
      get: runId => records.get(runId) ?? null,
      reserve: async ({ runId, ...record }) => {
        const stored = { runId, ...record };
        records.set(runId, stored);
        return stored;
      },
      release: async runId => {
        const released = records.get(runId) ?? null;
        releaseMutations += 1;
        records.delete(runId);
        throw Object.assign(new Error('lost release acknowledgement'), { released });
      }
    }
  });
  const started = await engine.startVersionedRun({
    viewer,
    actor,
    environmentId: 'env-a',
    executionGrant: { token: 'blind-start' },
    requestId: 'request-blind-start'
  });
  records.get(started.runId).snapshot.task.resultGroups[0].results[0].quantity = null;
  worldTime = 1060;
  const request = {
    actor,
    runId: started.runId,
    expectedRevision: started.run.runRevision,
    executionGrant: { token: 'blind-cleanup' },
    requestId: 'request-blind-cleanup'
  };

  await assert.rejects(
    () => engine.executeVersionedStage(request),
    error => error?.code === 'RECOVERY_REQUIRED'
  );
  // The run is already in history, flagged, so a second request finds no active run to settle.
  await assert.rejects(
    () => engine.executeVersionedStage(request),
    error => error?.code === 'RUN_NOT_FOUND'
  );

  assert.equal(releaseMutations, 1);
  assert.deepEqual(runManager.getActiveRuns(actor), []);
  const [closed, ...more] = runManager.getRunHistory(actor);
  assert.deepEqual(more, []);
  assert.equal(closed.status, 'cancelled');
  assert.equal(closed.executionJournal.status, 'recoveryRequired');
  assert.equal(closed.executionJournal.effects[0].effectId, 'reservation');
  assert.equal(closed.executionJournal.effects[0].phase, 'applying');
});

test('repeated world-time ticks clean stale and invalid versioned runs through authority only once', async () => {
  for (const scenario of ['environment', 'task', 'invalid']) {
    resetActor();
    let worldTime = 1000;
    const runManager = makeRunManager({ now: () => worldTime });
    const active = await createWaitingRun(runManager, actor, {
      lifecycleVersion: 1,
      completionMode: 'worldTime'
    });
    worldTime = 1060;
    const invalidTask = timedTask({
      resolutionMode: 'straight',
      resultGroups: [{
        id: 'group-a',
        name: 'Iron', checkOutcomeIds: ['tier-Iron'],
        results: [{ id: 'result-a', componentId: 'comp-a', quantity: NaN }]
      }]
    });
    const environments =
      scenario === 'environment'
        ? []
        : scenario === 'task'
          ? [environment(timedTask({ id: 'replacement-task' }))]
          : [environment(invalidTask)];
    let requests = 0;
    const engineRef = { current: null };
    const authority = {
      consumeExecutionGrant: async () => ({ operationId: `world-time-${scenario}` }),
      requestExecute: async ({ actor: runActor, runId, expectedRevision, trigger }) => {
        requests += 1;
        return engineRef.current.executeVersionedStage({
          actor: runActor,
          runId,
          expectedRevision,
          trigger,
          executionGrant: { token: `world-time-${scenario}` },
          requestId: `request-world-time-${scenario}`
        });
      }
    };
    engineRef.current = makeEngine({ runManager, environments, versionedRunAuthority: authority });

    const first = await engineRef.current.processWorldTime(worldTime);
    const second = await engineRef.current.processWorldTime(worldTime + 60);

    assert.equal(first.errors.length, 0, `${scenario}: ${JSON.stringify(first.errors)}`);
    assert.equal(first.processed.length, 1, scenario);
    assert.equal(first.processed[0].state, scenario === 'invalid' ? 'cleared' : 'cancelled');
    assert.deepEqual(second.processed, [], scenario);
    assert.equal(requests, 1, scenario);
    assert.deepEqual(runManager.getActiveRuns(actor), [], scenario);
    assert.equal(runManager.getRunHistory(actor).length, 1, scenario);
    assert.equal(runManager.getRunHistory(actor)[0].id, active.id, scenario);
  }
});

test('versioned world-time completion routes only eligible no-check runs through authority', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const task = timedTask({ resolutionMode: 'straight' });
  await createWaitingRun(runManager, actor, {
    lifecycleVersion: 1,
    completionMode: 'worldTime'
  });
  worldTime = 1060;
  const executions = [];
  const calls = {};
  const engine = makeEngine({
    runManager,
    environments: [environment(task)],
    calls,
    versionedRunAuthority: {
      requestExecute: async (payload) => {
        executions.push(payload);
        return { success: true, state: 'succeeded', runId: payload.runId };
      }
    }
  });

  const result = await engine.processWorldTime(worldTime);

  assert.equal(result.completed.length, 1);
  assert.equal(executions.length, 1);
  assert.equal(executions[0].trigger, 'worldTime');
  assert.deepEqual(calls.createResults, [], 'the observing tick never applies effects locally');

  resetActor();
  worldTime = 1000;
  const routedManager = makeRunManager({ now: () => worldTime });
  await createWaitingRun(routedManager, actor, {
    lifecycleVersion: 1,
    completionMode: 'worldTime'
  });
  worldTime = 1060;
  const routedExecutions = [];
  const routedEngine = makeEngine({
    runManager: routedManager,
    versionedRunAuthority: {
      requestExecute: async (payload) => routedExecutions.push(payload)
    }
  });
  const blocked = await routedEngine.processWorldTime(worldTime);
  assert.equal(blocked.errors[0].code, 'AUTOMATIC_CHECK_REQUIRED');
  assert.deepEqual(routedExecutions, []);
  assert.equal(routedManager.getActiveRuns(actor)[0].completionMode, 'worldTime');
});

test('authoritative manual collection persists and settles ordered gathering effects', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const task = timedTask({ resolutionMode: 'straight' });
  const active = await createWaitingRun(runManager, actor, {
    lifecycleVersion: 1,
    completionMode: 'manual'
  });
  worldTime = 1060;
  const createdResults = [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2 }];
  const published = [];
  const calls = {};
  const engine = makeEngine({
    runManager,
    environments: [environment(task)],
    createdResults,
    calls,
    getRunViewer: async () => viewer,
    hookPublisher: { publishAttemptCompleted: (payload) => published.push(payload) },
    isPrimaryGM: () => true,
    onCreateResults: async () => {
      const journal = runManager.getRunHistory(actor)[0].executionJournal;
      assert.equal(journal.status, 'planned', 'terminal history precedes item creation');
      assert.equal(journal.effects.find((effect) => effect.effectId === 'results').phase, 'applying');
    },
    versionedRunAuthority: {
      consumeExecutionGrant: async (_grant, context) => {
        assert.equal(context.operation, 'execute');
        return { operationId: 'collect-operation' };
      }
    }
  });

  const result = await engine.executeVersionedStage({
    actor,
    runId: active.id,
    expectedRevision: 0,
    executionGrant: { token: 'collect' },
    requestId: 'request-collect'
  });

  assert.equal(result.success, true);
  assert.deepEqual(runManager.getActiveRuns(actor), []);
  const terminal = runManager.getRunHistory(actor)[0];
  assert.equal(terminal.status, 'succeeded');
  assert.equal(terminal.executionJournal.status, 'committed');
  assert.ok(terminal.executionJournal.effects.every((effect) => effect.phase === 'applied'));
  assert.deepEqual(
    terminal.executionJournal.effects.map((effect) => effect.effectId),
    ['economy', 'results', 'complications', 'tools', 'events', 'reservation', 'presentation']
  );
  assert.equal(
    terminal.executionJournal.effects.find((effect) => effect.effectId === 'results').receipt[0]
      .itemUuid,
    'Item.iron'
  );
  assert.deepEqual(terminal.createdResults, [], 'the execution receipt is the sole v1 award authority');
  assert.equal(calls.createResults.length, 1);
  assert.equal(published.length, 1);

  const duplicate = await engine.executeVersionedStage({
    actor,
    runId: active.id,
    expectedRevision: 0,
    executionGrant: { token: 'collect-duplicate' },
    requestId: 'request-collect'
  });
  assert.equal(duplicate.success, true);
  assert.equal(calls.createResults.length, 1);
  assert.equal(published.length, 1);
});

for (const failed of [false, true]) {
  test(`versioned completion projects actual receipts through every persisted phase (failed=${failed})`, async () => {
    resetActor();
    let now = 1000;
    const manager = makeRunManager({ now: () => now });
    const active = await createWaitingRun(manager, actor, { lifecycleVersion: 1 });
    now = 1060;
    const name = failed ? 'Barren' : 'Iron';
    const task = timedTask({ resultGroups: [{ id: 'output', name, checkOutcomeIds: [`tier-${name}`], results: [{ id: 'authored', componentId: 'comp-a', quantity: 99 }] }] });
    const actual = [{ actorUuid: actor.uuid, itemUuid: 'Item.actual', componentId: 'comp-a', name: 'Actual ore', quantity: 3 }];
    const snapshots = [];
    const save = actor.setFlag.bind(actor);
    actor.setFlag = async (...args) => { const result = await save(...args); snapshots.push(structuredClone(actor.flags)); return result; };
    const calls = {};
    try {
      const engine = makeEngine({ runManager: manager, environments: [environment(task)], createdResults: actual,
        plannedResults: [{ ...actual[0], name: 'UNAPPLIED_PLAN', quantity: 99 }], calls, getRunViewer: async () => viewer,
        versionedRunAuthority: { consumeExecutionGrant: async () => ({ operationId: 'receipt-operation', resolvedCheckResult: { success: !failed, outcome: name, value: failed ? 1 : 21, data: { outcomeId: `tier-${name}` } } }) },
      });
      await engine.executeVersionedStage({ actor, runId: active.id, expectedRevision: 0, executionGrant: {}, requestId: 'receipt-request' });
      const phases = new Set();
      for (const flags of snapshots) {
        const reader = new FakeActor();
        reader.flags = flags;
        const fresh = makeRunManager();
        const raw = fresh.getRunHistory(reader)[0];
        if (!raw) continue;
        const effect = raw.executionJournal.effects.find((entry) => entry.effectId === 'results');
        phases.add(`${raw.executionJournal.status}/${effect.phase}`);
        const projected = new RunJournalBuilder({ gatheringRunSource: fresh }).buildListing({ actor: reader, viewer }).history[0];
        assert.deepEqual(projected.createdResults.map((entry) => entry.quantity), effect.phase === 'applied' ? [3] : []);
        assert.doesNotMatch(JSON.stringify(projected), /UNAPPLIED_PLAN|99/);
      }
      for (const phase of ['planned/planned', 'planned/applying', 'planned/applied', 'committed/applied']) assert.ok(phases.has(phase), phase);
      const reloaded = makeRunManager().getRunHistory(actor)[0];
      assert.equal(reloaded.status, failed ? 'failed' : 'succeeded');
      assert.equal(reloaded.executionJournal.effects.find((entry) => entry.effectId === 'results').receipt[0].quantity, 3);
      assert.equal(calls.createResults.length, 1, 'no projection replays the award');
    } finally {
      actor.setFlag = save;
    }
  });
}

test('versioned routed collection describes and consumes only the GM-resolved check', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const active = await createWaitingRun(runManager, actor, {
    lifecycleVersion: 1,
    completionMode: 'manual'
  });
  worldTime = 1060;
  const evaluations = [];
  const expectedSpeaker = {
    scene: 'scene-1',
    token: 'token-gatherer',
    actor: actor.id,
    alias: actor.name
  };
  const originalChatMessage = globalThis.ChatMessage;
  globalThis.ChatMessage = {
    getSpeaker: ({ actor: speakerActor }) => ({
      scene: 'scene-1',
      token: 'token-gatherer',
      actor: speakerActor.id,
      alias: speakerActor.name
    })
  };
  const engine = makeEngine({
    runManager,
    getRunViewer: async () => viewer,
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
    versionedRunAuthority: {
      consumeExecutionGrant: async (_grant, context) => ({
        operationId: `${context.operation}-operation`,
        ...(context.operation === 'execute'
          ? { resolvedCheckResult: { success: true, outcome: 'Iron', value: 21, data: { outcomeId: 'tier-Iron' } } }
          : {})
      }),
      evaluatePreparedRunCheck: async (...args) => {
        evaluations.push(args);
        return evaluatePreparedRunCheck(...args);
      }
    }
  });

  const originalRoll = globalThis.Roll;
  const posts = [];
  class PreparedRoll {
    constructor(formula) {
      this.formula = formula;
      this.total = 18;
      this.dice = [];
    }
    async evaluate() {
      return this;
    }
    toJSON() {
      return { formula: this.formula, total: this.total, terms: [] };
    }
  }
  class ReconstructedRoll {
    static fromData(data) {
      assert.equal(data.formula, '1d20');
      return new ReconstructedRoll();
    }
    async toMessage(messageData, options) {
      posts.push({ messageData, options });
    }
  }
  globalThis.Roll = PreparedRoll;
  try {
    const descriptor = await engine.describeVersionedStageCheck({
      actor,
      runId: active.id,
      preparationGrant: { token: 'prepare' },
      requestId: 'request-prepare'
    });
    assert.equal(descriptor.required, true);
    assert.equal(descriptor.publicPrompt.mode, 'routedByCheck');
    assert.equal(descriptor.privateEvaluation.slot, 'routed');
    assert.equal(descriptor.privateEvaluation.secret, false);
    assert.deepEqual(descriptor.privateEvaluation.speaker, expectedSpeaker);
    assert.equal(descriptor.privateEvaluation.flavor, 'Gather Iron — Gathering check (DC 15)');

    const privateEvaluation = JSON.parse(JSON.stringify(descriptor.privateEvaluation));
    const evaluated = await engine.evaluatePreparedVersionedCheck({
      actor,
      privateEvaluation,
      decision: { bonus: '1' }
    });
    assert.equal(evaluated.engineEvaluated, true);
    assert.equal(evaluations[0][0].taskId, 'task-a');
    assert.equal(evaluations[0][1], actor);

    const handoff = JSON.parse(JSON.stringify(evaluated.rollHandoff));
    const posted = await postCheckRollHandoff(handoff, { Roll: ReconstructedRoll });
    assert.equal(posted.success, true);
    assert.deepEqual(posts[0].messageData.speaker, expectedSpeaker);
    assert.equal(posts[0].messageData.flavor, 'Gather Iron — Gathering check (DC 15)');
  } finally {
    if (originalRoll === undefined) delete globalThis.Roll;
    else globalThis.Roll = originalRoll;
    if (originalChatMessage === undefined) delete globalThis.ChatMessage;
    else globalThis.ChatMessage = originalChatMessage;
  }

  const result = await engine.executeVersionedStage({
    actor,
    runId: active.id,
    expectedRevision: 0,
    executionGrant: { token: 'execute' },
    requestId: 'request-execute'
  });
  assert.equal(result.success, true);
  assert.equal(result.checkResult.outcome, 'Iron');
});

test('versioned blind check preparation keeps task identity and roll terms private', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const active = await createWaitingRun(runManager, actor, {
    taskId: 'blind:env-a',
    lifecycleVersion: 1,
    completionMode: 'manual'
  });
  const task = timedTask();
  const env = environment(task, { selectionMode: 'blind' });
  worldTime = 1060;
  const expectedSpeaker = {
    scene: 'scene-1',
    token: 'token-gatherer',
    actor: actor.id,
    alias: actor.name
  };
  const originalChatMessage = globalThis.ChatMessage;
  globalThis.ChatMessage = {
    create: () => {},
    getSpeaker: ({ actor: speakerActor }) => ({
      scene: 'scene-1',
      token: 'token-gatherer',
      actor: speakerActor.id,
      alias: speakerActor.name
    })
  };
  const engine = makeEngine({
    runManager,
    environments: [env],
    versionedRunAuthority: {
      consumeExecutionGrant: async () => ({ operationId: 'blind-prepare-operation' })
    }
  });
  engine.installBlindRunStore({
    store: {
      get: (runId) => runId === active.id
        ? {
            taskId: task.id,
            snapshot: {
              task,
              events: [],
              rules: {},
              useLegacyTaskItemSelectionMode: false,
              eventSelectionMode: null,
              eventLimit: null,
              eventPolicy: null,
              conditions: {}
            }
          }
        : null
    }
  });

  const originalRoll = globalThis.Roll;
  const messages = [];
  globalThis.Roll = class {
    constructor(formula) {
      this.formula = formula;
      this.total = 18;
      this.dice = [];
    }
    async evaluate() {
      return this;
    }
    async toMessage(messageData, options) {
      messages.push({ messageData, options });
    }
  };
  try {
    const descriptor = await engine.describeVersionedStageCheck({
      actor,
      runId: active.id,
      preparationGrant: { token: 'blind-prepare' },
      requestId: 'request-blind-prepare'
    });

    assert.equal(descriptor.publicPrompt.label, 'FABRICATE.Gathering.BlindTaskLabel');
    assert.equal(descriptor.publicPrompt.mode, 'routedByCheck');
    assert.equal(descriptor.privateEvaluation.secret, true);
    assert.equal(descriptor.privateEvaluation.taskId, task.id);
    assert.deepEqual(descriptor.privateEvaluation.speaker, expectedSpeaker);
    assert.equal(
      descriptor.privateEvaluation.flavor,
      'FABRICATE.Gathering.BlindTaskLabel — Gathering check (DC 15)'
    );
    assert.equal(descriptor.privateEvaluation.flavor.includes(task.name), false);
    assert.equal('rollFormula' in descriptor.publicPrompt, false);

    const evaluated = await evaluatePreparedRunCheck(
      JSON.parse(JSON.stringify(descriptor.privateEvaluation)),
      actor,
      {},
      { secret: true, failureMessage: 'Gathering check failed' }
    );
    assert.equal(evaluated.rollHandoff, undefined);
    assert.equal(JSON.stringify(evaluated).includes(task.name), false);
    assert.equal(messages.length, 1);
    assert.deepEqual(messages[0].messageData.speaker, expectedSpeaker);
    assert.equal(
      messages[0].messageData.flavor,
      'FABRICATE.Gathering.BlindTaskLabel — Gathering check (DC 15)'
    );
    assert.equal(messages[0].messageData.flavor.includes(task.name), false);
  } finally {
    if (originalRoll === undefined) delete globalThis.Roll;
    else globalThis.Roll = originalRoll;
    if (originalChatMessage === undefined) delete globalThis.ChatMessage;
    else globalThis.ChatMessage = originalChatMessage;
  }
});

test('ambiguous versioned award requires recovery and is never replayed', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const task = timedTask({ resolutionMode: 'straight' });
  const active = await createWaitingRun(runManager, actor, {
    lifecycleVersion: 1,
    completionMode: 'manual'
  });
  worldTime = 1060;
  let awardCalls = 0;
  const engine = makeEngine({
    runManager,
    environments: [environment(task)],
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
    getRunViewer: async () => viewer,
    onCreateResults: async () => {
      awardCalls += 1;
      throw new Error('lost item-create acknowledgement');
    },
    versionedRunAuthority: {
      consumeExecutionGrant: async () => ({ operationId: 'uncertain-operation' })
    }
  });

  await assert.rejects(
    () => engine.executeVersionedStage({
      actor,
      runId: active.id,
      expectedRevision: 0,
      executionGrant: { token: 'collect' },
      requestId: 'request-uncertain'
    }),
    (error) => error.code === 'RECOVERY_REQUIRED'
  );
  assert.equal(runManager.getRunHistory(actor)[0].executionJournal.status, 'recoveryRequired');
  const projected = new RunJournalBuilder({ gatheringRunSource: makeRunManager() }).buildListing({ actor, viewer }).history[0];
  assert.deepEqual(projected.createdResults, [], 'an unacknowledged award is not an applied receipt');
  assert.equal(projected.recoveryEvidence.required, true);

  await assert.rejects(
    () => engine.executeVersionedStage({
      actor,
      runId: active.id,
      expectedRevision: 0,
      executionGrant: { token: 'collect-again' },
      requestId: 'request-uncertain'
    }),
    (error) => error.code === 'RUN_NOT_FOUND'
  );
  assert.equal(awardCalls, 1);
});

test('paused, stale, unsupported, and missing versioned executions have zero effects', async () => {
  for (const scenario of ['paused', 'stale', 'unsupported', 'missing']) {
    resetActor();
    let worldTime = 1000;
    const runManager = makeRunManager({ now: () => worldTime });
    let runId = 'missing-run';
    let expectedRevision = 0;
    if (scenario === 'unsupported') {
      actor.flags.fabricate.gatheringRuns = {
        active: {
          future: {
            id: 'future',
            lifecycleVersion: 2,
            craftingSystemId: 'system-a',
            environmentId: 'env-a',
            taskId: 'task-a',
            status: 'waitingTime',
            startedAtWorldTime: 1000,
            updatedAtWorldTime: 1000,
            timeGate: { requiredSeconds: 60, initiatedAt: 1000, availableAt: 1060 }
          }
        },
        history: []
      };
      runId = 'future';
    } else if (scenario !== 'missing') {
      const run = await createWaitingRun(runManager, actor, {
        lifecycleVersion: 1,
        completionMode: 'manual'
      });
      runId = run.id;
      if (scenario === 'paused') {
        await runManager.pauseRun(actor, run.id, { expectedRevision: 0 });
        expectedRevision = 1;
      } else {
        expectedRevision = 99;
      }
    }
    worldTime = 1060;
    const calls = {};
    const engine = makeEngine({
      runManager,
      calls,
      versionedRunAuthority: {
        consumeExecutionGrant: async () => ({ operationId: `${scenario}-operation` })
      }
    });

    await assert.rejects(
      () => engine.executeVersionedStage({
        actor,
        runId,
        expectedRevision,
        executionGrant: { token: scenario },
        requestId: `request-${scenario}`
      }),
      (error) => ['RUN_PAUSED', 'STALE_RUN_REVISION', 'UNSUPPORTED_RUN', 'RUN_NOT_FOUND'].includes(error.code),
      scenario
    );
    assert.deepEqual(calls.createResults, [], scenario);
    assert.deepEqual(calls.applyTools, [], scenario);
    assert.deepEqual(calls.failureFeedback, [], scenario);
  }
});

test('versioned cancellation archives without refunding sunk gathering costs', async () => {
  resetActor();
  const runManager = makeRunManager();
  const active = await createWaitingRun(runManager, actor, {
    lifecycleVersion: 1,
    completionMode: 'manual',
    economyEvidence: { stamina: { spent: 3 } }
  });
  const engine = makeEngine({
    runManager,
    versionedRunAuthority: {
      consumeExecutionGrant: async (_grant, context) => {
        assert.equal(context.operation, 'cancel');
        return { operationId: 'cancel-operation' };
      }
    }
  });

  const result = await engine.cancelVersionedRun({
    actor,
    runId: active.id,
    expectedRevision: 0,
    executionGrant: { token: 'cancel' },
    requestId: 'request-cancel'
  });

  assert.equal(result.success, true);
  assert.equal(result.refunded, false);
  assert.equal(runManager.getRunHistory(actor)[0].status, 'cancelled');
  assert.deepEqual(runManager.getRunHistory(actor)[0].economyEvidence, {
    stamina: { spent: 3 }
  });
});

test('non-blind timed task resolves from its start-time mode and results after live edits', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const task = timedTask({ resolutionMode: 'straight' });
  const env = environment(task);
  const calls = {};
  const engine = makeEngine({
    runManager,
    environments: [env],
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.original', quantity: 2 }],
    calls
  });

  const started = await engine.startAttempt({
    viewer,
    actor,
    environmentId: 'env-a',
    taskId: 'task-a'
  });
  const active = runManager.getActiveRuns(actor)[0];
  assert.equal(started.state, 'waitingTime');
  assert.equal(active.economyEvidence.runtimeSnapshot.task.resolutionMode, 'straight');

  task.resolutionMode = 'routed';
  task.resultGroups = [{
    id: 'edited-group',
    name: 'Edited',
    results: [{ id: 'edited-result', componentId: 'comp-edited', quantity: 9 }]
  }];
  worldTime = 1060;

  const result = await engine.processWorldTime(worldTime);

  assert.equal(result.completed[0].state, 'succeeded');
  assert.deepEqual(calls.evaluateCheck, [], 'the edited routed mode is not read at maturity');
  assert.deepEqual(calls.planResults[0].resultGroups, [
    {
      id: 'group-a',
      name: 'Iron', checkOutcomeIds: ['tier-Iron'],
      results: [{ id: 'result-a', componentId: 'comp-a', quantity: 2, resultRowId: 'group-a:result-a:0' }]
    }
  ]);
});

test('timed d100 history retains the shared roll and every evaluated row when nothing drops', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const task = nodesLibraryTask({
    dropRows: [
      {
        id: 'row-missed',
        componentId: 'comp-a',
        quantity: 2,
        dropRate: 5,
        enabled: true
      }
    ]
  });
  const env = environment([], {
    compositionMode: 'automatic',
    tasks: [],
    conditions: { weather: 'rain' }
  });
  const environments = [env];
  const richState = makeNodesRichState(environments, {
    tasks: [task],
    rollD100: () => 50
  });
  const engine = makeEngine({ runManager, environments, richState });

  const started = await engine.startAttempt({
    viewer,
    actor,
    environmentId: 'env-a',
    taskId: task.id
  });
  assert.equal(started.state, 'waitingTime');
  worldTime = 1060;

  const result = await engine.processWorldTime(worldTime);
  const history = runManager.getRunHistory(actor)[0];

  assert.equal(result.completed.length, 1);
  assert.deepEqual(history.createdResults, []);
  assert.deepEqual(history.checkResult.items, []);
  assert.equal(history.checkResult.roll, 50);
  assert.deepEqual(
    history.checkResult.itemRows.map((row) => [row.id, row.roll, row.finalDropRate, row.dropped]),
    [['row-missed', 50, 5, false]]
  );
});

test('matured legacy run rejects an invalid live result quantity before terminal side effects', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  await createWaitingRun(runManager);
  worldTime = 1060;
  const task = timedTask({
    resolutionMode: 'straight',
    resultGroups: [{
      id: 'group-a',
      name: 'Iron', checkOutcomeIds: ['tier-Iron'],
      results: [{ id: 'result-a', componentId: 'comp-a', quantity: NaN }]
    }]
  });
  const calls = {};
  const engine = makeEngine({ runManager, environments: [environment(task)], calls });

  const result = await engine.processWorldTime(worldTime);

  assert.equal(result.cleared.length, 1);
  assert.deepEqual(runManager.getActiveRuns(actor), []);
  assert.deepEqual(runManager.getRunHistory(actor), []);
  assert.deepEqual(calls.planResults, []);
  assert.deepEqual(calls.createResults, []);
  assert.deepEqual(calls.planTools, []);
  assert.deepEqual(calls.applyTools, []);
  assert.deepEqual(calls.failureFeedback, []);
});

test('timed straight and routed attempts resolve one independent environmental event', async () => {
  for (const mode of ['straight', 'routed']) {
    resetActor();
    let worldTime = 1000;
    const runManager = makeRunManager({ now: () => worldTime });
    const task = timedTask({ resolutionMode: mode });
    const env = environment(task);
    const event = { id: `event-${mode}`, name: `${mode} rockfall` };
    env.events = [event];
    const evidence = { rows: [], events: [{ eventId: event.id, contributions: [] }] };
    const eventCalls = [];
    const sceneCalls = [];
    const published = [];
    const richState = {
      resolveEnvironmentalEvents: async (payload) => {
        eventCalls.push(payload);
        return {
          status: 'succeeded',
          events: [event],
          eventPolicy: 'successWithEvent',
          characterModifierSnapshot: evidence
        };
      }
    };
    const calls = {};
    const engine = makeEngine({
      runManager,
      environments: [env],
      richState,
      eventSceneTrigger: {
        apply: async (payload) => {
          sceneCalls.push(payload);
        }
      },
      hookPublisher: {
        publishAttemptCompleted: (payload) => {
          published.push(payload);
        }
      },
      isPrimaryGM: () => true,
      calls
    });
    if (mode === 'routed') routedRoll(true);
    try {
      const started = await engine.startAttempt({
        viewer,
        actor,
        environmentId: 'env-a',
        taskId: 'task-a'
      });
      assert.equal(started.state, 'waitingTime', mode);
      worldTime = 1060;

      const result = await engine.processWorldTime(worldTime);

      assert.equal(result.completed[0].state, 'succeeded', mode);
      assert.equal(eventCalls.length, 1, `${mode} rolls events exactly once at maturity`);
      const history = runManager.getRunHistory(actor)[0];
      assert.deepEqual(history.checkResult.events, [event]);
      assert.equal(history.checkResult.eventPolicy, 'successWithEvent');
      assert.deepEqual(history.checkResult.characterModifierSnapshot, evidence);
      assert.deepEqual(history.characterModifierSnapshot, evidence);
      assert.deepEqual(sceneCalls[0].events, [event]);
      assert.deepEqual(published[0].checkResult.events, [event]);
    } finally {
      if (mode === 'routed') delete globalThis.Roll;
    }
  }
});

test('processWorldTime completes matured failure without results and applies feedback after history persistence', async () => {
  resetActor();
  let worldTime = 1000;
  const realRunManager = makeRunManager({ now: () => worldTime });
  await createWaitingRun(realRunManager);
  worldTime = 1060;
  const order = [];
  const runManager = {
    getMaturedWaitingRuns: (...args) => realRunManager.getMaturedWaitingRuns(...args),
    settleHistory: (...args) => realRunManager.settleHistory(...args),
    completeRun: async (...args) => {
      order.push('completeRun');
      return realRunManager.completeRun(...args);
    },
    clearActiveRun: (...args) => realRunManager.clearActiveRun(...args),
    cancelRun: (...args) => realRunManager.cancelRun(...args)
  };
  const calls = {};
  const usedTools = [{ actorUuid: actor.uuid, itemUuid: 'Item.pick', quantity: 1, name: null, img: null }];
  const task = timedTask({
    toolIds: ['tool-pick'],
    failureOutcome: { mode: 'text', text: 'The vein is exhausted.' }
  });
  routedRoll(false); // miss the success tier → routed failure
  try {
    const engine = makeEngine({
      runManager,
      environments: [environment(task)],
      usedTools,
      calls
    });

    const result = await engine.processWorldTime(worldTime);

    assert.equal(result.completed.length, 1);
    assert.equal(result.completed[0].state, 'failed');
    assert.deepEqual(realRunManager.getActiveRuns(actor), []);
    assert.equal(realRunManager.getRunHistory(actor)[0].status, 'failed');
    assert.deepEqual(realRunManager.getRunHistory(actor)[0].createdResults, []);
    assert.deepEqual(realRunManager.getRunHistory(actor)[0].usedTools, usedTools);
    assert.deepEqual(calls.createResults, []);
    assert.equal(calls.applyTools.length, 1);
    assert.equal(calls.applyTools[0].actor, actor);
    assert.equal(calls.failureFeedback.length, 1);
    assert.deepEqual(order, ['completeRun']);
  } finally {
    delete globalThis.Roll;
  }
});

test('processWorldTime ignores non-matured waitingTime runs', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  await createWaitingRun(runManager);
  const calls = {};
  const engine = makeEngine({ runManager, calls });

  const result = await engine.processWorldTime(1059);

  assert.deepEqual(result.processed, []);
  assert.equal(runManager.getActiveRuns(actor).length, 1);
  assert.deepEqual(runManager.getRunHistory(actor), []);
  assert.deepEqual(calls.createResults, []);
});

test('processWorldTime cancels matured runs whose references disappear before resume', async () => {
  resetActor();
  for (const missing of ['environment', 'task', 'system', 'actor']) {
    let worldTime = 1000;
    const runActor = new FakeActor({ id: `actor-${missing}`, uuid: `Actor.${missing}` });
    const runManager = makeRunManager({ actors: [runActor], now: () => worldTime });
    const run = await createWaitingRun(runManager, runActor);
    if (missing === 'actor') {
      runActor.flags.fabricate.gatheringRuns.active[run.id].actorUuid = 'Actor.missing';
      runManager.invalidateCache(runActor.uuid);
    }
    worldTime = 1060;
    const task = timedTask();
    const env = environment(task);
    const engine = makeEngine({
      runManager,
      actingActor: runActor,
      environments: missing === 'environment' ? [] : [missing === 'task' ? environment(timedTask({ id: 'other-task' })) : env],
      systems: missing === 'system' ? [] : [system()]
    });

    const result = await engine.processWorldTime(worldTime);

    assert.equal(result.cancelled.length, 1, missing);
    assert.equal(result.cancelled[0].runStatus, 'cancelled', missing);
    assert.deepEqual(runManager.getActiveRuns(runActor), [], missing);
    assert.equal(runManager.getRunHistory(runActor)[0].status, 'cancelled', missing);
  }
});

test('resume-time misconfiguration clears active run without history, results, tools, or feedback', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  await createWaitingRun(runManager);
  worldTime = 1060;
  // A routed timed task whose system has no routed gathering check formula is
  // misconfigured at resume time.
  const calls = {};
  const engine = makeEngine({
    runManager,
    systems: [system({ gatheringCraftingCheck: {} })],
    usedTools: [{ actorUuid: actor.uuid, itemUuid: 'Item.pick', quantity: 1 }],
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
    calls
  });

  const result = await engine.processWorldTime(worldTime);

  assert.equal(result.cleared.length, 1);
  assert.deepEqual(runManager.getActiveRuns(actor), []);
  assert.deepEqual(runManager.getRunHistory(actor), []);
  assert.deepEqual(calls.createResults, []);
  assert.deepEqual(calls.applyTools, []);
  assert.deepEqual(calls.failureFeedback, []);
});

test('post-history timed side effects are blocked if completeRun persistence fails', async () => {
  resetActor();
  const run = {
    id: 'run-ready',
    actorUuid: actor.uuid,
    userId: viewer.id,
    craftingSystemId: 'system-a',
    environmentId: 'env-a',
    taskId: 'task-a',
    status: 'waitingTime',
    startedAtWorldTime: 1000,
    updatedAtWorldTime: 1000,
    timeGate: { requiredSeconds: 60, initiatedAt: 1000, availableAt: 1060 },
    usedTools: [],
    createdResults: []
  };
  const runManager = {
    getMaturedWaitingRuns: () => [{ actor, run }],
    completeRun: async () => {
      throw Object.assign(new Error('flag write failed'), { code: 'FLAG_WRITE_FAILED' });
    }
  };
  const calls = {};
  routedRoll(false); // routed failure → plans tools, then completeRun throws
  try {
    const engine = makeEngine({
      runManager,
      environments: [environment(timedTask({ toolIds: ['tool-pick'] }))],
      usedTools: [{ actorUuid: actor.uuid, itemUuid: 'Item.pick', quantity: 1 }],
      calls
    });

    const result = await engine.processWorldTime(1060);

    assert.equal(result.errors.length, 1);
    assert.deepEqual(calls.planTools.length, 1);
    assert.deepEqual(calls.createResults, []);
    assert.deepEqual(calls.applyTools, []);
    assert.deepEqual(calls.failureFeedback, []);
  } finally {
    delete globalThis.Roll;
  }
});

test('post-history timed side effects are blocked when completeRun returns null', async () => {
  resetActor();
  const run = {
    id: 'run-ready',
    actorUuid: actor.uuid,
    userId: viewer.id,
    craftingSystemId: 'system-a',
    environmentId: 'env-a',
    taskId: 'task-a',
    status: 'waitingTime',
    startedAtWorldTime: 1000,
    updatedAtWorldTime: 1000,
    timeGate: { requiredSeconds: 60, initiatedAt: 1000, availableAt: 1060 },
    usedTools: [],
    createdResults: []
  };
  const runManager = {
    getMaturedWaitingRuns: () => [{ actor, run }],
    completeRun: async () => null
  };
  const calls = {};
  routedRoll(true); // routed success → plans results, then completeRun returns null
  try {
    const engine = makeEngine({
      runManager,
      environments: [environment(timedTask({ toolIds: ['tool-pick'] }))],
      createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2 }],
      usedTools: [{ actorUuid: actor.uuid, itemUuid: 'Item.pick', quantity: 1 }],
      calls
    });

    const result = await engine.processWorldTime(1060);

    assert.deepEqual(result.completed, []);
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0].code, 'TERMINAL_HISTORY_NOT_WRITTEN');
    assert.equal(calls.planResults.length, 1);
    assert.equal(calls.planTools.length, 1);
    assert.deepEqual(calls.createResults, []);
    assert.deepEqual(calls.applyTools, []);
    assert.deepEqual(calls.failureFeedback, []);
  } finally {
    delete globalThis.Roll;
  }
});

test('fresh manual restart after resume-time misconfiguration repair is possible', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime, ids: ['stuck-run', 'fresh-run'] });
  await createWaitingRun(runManager);
  worldTime = 1060;
  // The system has no routed gathering check formula, so the matured run clears
  // as a misconfiguration.
  const engine = makeEngine({
    runManager,
    environments: [environment(timedTask())],
    systems: [system({ gatheringCraftingCheck: {} })]
  });
  await engine.processWorldTime(worldTime);
  assert.deepEqual(runManager.getActiveRuns(actor), []);

  const repairedTask = timedTask();
  const repairedEngine = makeEngine({ runManager, environments: [environment(repairedTask)] });
  const restarted = await repairedEngine.startAttempt({
    viewer,
    actor,
    environmentId: 'env-a',
    taskId: 'task-a'
  });

  assert.equal(restarted.accepted, true);
  assert.equal(restarted.state, 'waitingTime');
  assert.equal(restarted.runId, 'fresh-run');
  assert.equal(runManager.getActiveRuns(actor).length, 1);
});

test('non-GM blind missing-task timed cancellation history and result do not expose the original task', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const secretTask = timedTask({
    id: 'secret-task',
    name: 'Secret Mooncap Patch'
  });
  await createWaitingRun(runManager, actor, { taskId: secretTask.id });
  worldTime = 1060;
  const replacementTask = timedTask({
    id: 'replacement-task',
    name: 'Replacement Task'
  });
  const engine = makeEngine({
    runManager,
    environments: [environment(replacementTask, { selectionMode: 'blind' })]
  });

  const result = await engine.processWorldTime(worldTime);
  const history = runManager.getRunHistory(actor);
  const serializedResult = JSON.stringify(result);
  const serializedHistory = JSON.stringify(history);

  assert.equal(result.cancelled.length, 1);
  assert.equal(result.cancelled[0].taskId, null);
  assert.deepEqual(runManager.getActiveRuns(actor), []);
  assert.equal(history.length, 1);
  assert.equal(history[0].status, 'cancelled');
  assert.equal(history[0].taskId, 'blind');
  assert.deepEqual(history[0].createdResults, []);
  assert.deepEqual(history[0].usedTools, []);
  assert.deepEqual(history[0].checkResult, { blind: true, status: 'cancelled' });
  for (const text of ['secret-task', 'Secret Mooncap Patch']) {
    assert.equal(serializedResult.includes(text), false, text);
    assert.equal(serializedHistory.includes(text), false, text);
  }
});

test('non-GM blind timed terminal history remains redacted and generic', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const secretTask = timedTask({
    id: 'secret-mooncap-task',
    name: 'Secret Mooncap Patch',
    toolIds: ['tool-sickle']
  });
  await createWaitingRun(runManager, actor, { taskId: secretTask.id });
  worldTime = 1060;
  const calls = {};
  routedRoll(true);
  try {
    const engine = makeEngine({
      runManager,
      environments: [environment(secretTask, { selectionMode: 'blind' })],
      createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.secret-mooncap', quantity: 1 }],
      usedTools: [{ actorUuid: actor.uuid, itemUuid: 'Item.silver-sickle', quantity: 1 }],
      calls
    });

    const result = await engine.processWorldTime(worldTime);
    const history = runManager.getRunHistory(actor);
    const serializedResult = JSON.stringify(result);
    const serializedHistory = JSON.stringify(history);

    assert.equal(result.completed.length, 1);
    assert.equal(result.completed[0].taskId, null);
    assert.equal(history.length, 1);
    assert.equal(history[0].taskId, 'blind');
    assert.deepEqual(history[0].createdResults, []);
    assert.deepEqual(history[0].usedTools, []);
    assert.deepEqual(history[0].checkResult, { blind: true, status: 'succeeded' });
    for (const text of ['secret-mooncap-task', 'Secret Mooncap Patch', 'silver-sickle', 'secret-mooncap']) {
      assert.equal(serializedResult.includes(text), false, text);
      assert.equal(serializedHistory.includes(text), false, text);
    }
  } finally {
    delete globalThis.Roll;
  }
});

test('timed nodes-mode maturity decrements the environment node on a successful onSuccess gather', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  // Library-driven env (composeEnvironment supplies the task); embedded tasks: [].
  const env = environment([], { compositionMode: 'automatic', tasks: [] });
  const environments = [env];
  const richState = makeNodesRichState(environments);
  await createWaitingRun(runManager);
  worldTime = 1060;
  const engine = makeEngine({ runManager, environments, richState });

  const result = await engine.processWorldTime(worldTime);

  // A d100 gather with no triggered event matures as succeeded, so the
  // onSuccess node pool depletes by one on the ENVIRONMENT (nodeRuntime[taskId]).
  assert.equal(result.completed.length, 1);
  assert.equal(result.completed[0].state, 'succeeded');
  assert.equal(env.nodeRuntime['task-a'].current, 2, 'the environment node decremented by 1 at maturity');
  assert.equal(env.nodeRuntime['task-a'].max, 3);
  assert.equal(
    result.completed[0].run.economyEvidence.node.remaining,
    2,
    'the committed rich evidence reflects the decremented environment pool'
  );
});

test('timed nodes-mode maturity does not decrement the environment node on a failed onSuccess gather', async () => {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const env = environment([], { compositionMode: 'automatic', tasks: [], dangerTags: ['hazardous'] });
  const environments = [env];
  // A guaranteed event under a failureWithEvent policy forces the matured
  // d100 outcome to 'failed', so the onSuccess pool must stay untouched.
  const richState = makeNodesRichState(environments, {
    events: [{ id: 'haz-a', name: 'Cave-in', enabled: true, dangerTags: ['hazardous'], dropRate: 100 }],
    rules: { eventSelectionMode: 'all', eventPolicy: 'failureWithEvent' }
  });
  await createWaitingRun(runManager);
  worldTime = 1060;
  const engine = makeEngine({ runManager, environments, richState });

  const result = await engine.processWorldTime(worldTime);

  assert.equal(result.completed.length, 1);
  assert.equal(result.completed[0].state, 'failed');
  assert.equal(env.nodeRuntime?.['task-a'], undefined, 'no node state is written for a failed onSuccess gather');
});

// The run's `economyEvidence.runtimeSnapshot` rebuilds the environment at resume, and a spread drops
// the non-enumerable composition libraries, so the world-owned modifier library must be carried over.
const MODIFIER_LIBRARY = [{ id: 'str', label: 'Strength', expression: '@str' }];

function modifierRef() {
  return { id: 'ref-1', modifierId: 'str', operator: '+' };
}

/** A timed library task and a real rich-state service whose composed environment carries the library. */
function modifierWorld({ events = [], task = null, evaluateCalls = [], slice = {} } = {}) {
  resetActor();
  let worldTime = 1000;
  const runManager = makeRunManager({ now: () => worldTime });
  const libraryTask = task ?? nodesLibraryTask({
    nodes: undefined,
    dropRows: [{ id: 'row-a', componentId: 'comp-a', quantity: 2, dropRate: 100, enabled: true, characterModifiers: [modifierRef()] }]
  });
  const env = environment([], { compositionMode: 'automatic', tasks: [] });
  const settings = new Map([[SETTING_KEYS.GATHERING_CONFIG, { systems: { 'system-a': { tasks: [libraryTask], events, ...slice } } }], UPGRADED_WORLD]);
  const richState = new GatheringRichStateService({
    getSetting: key => settings.get(key),
    setSetting: async (key, value) => { settings.set(key, value); return value; },
    settingKey: SETTING_KEYS.GATHERING_CONFIG,
    rollD100: () => 1,
    hooks: { callAll: () => {} },
    evaluateExpression: async (payload) => { evaluateCalls.push(payload); return 3; }
  });
  const engine = makeEngine({
    runManager,
    environments: [env],
    richState,
    systems: [system({ modifiers: MODIFIER_LIBRARY })],
    createdResults: [{ actorUuid: actor.uuid, itemUuid: 'Item.iron', quantity: 2, name: null, img: null }]
  });
  return { engine, runManager, mature: () => engine.processWorldTime((worldTime = 1060)) };
}

test('a resumed run keeps the composed modifier and tool libraries on its snapshot environment', async () => {
  const { engine, runManager } = modifierWorld();
  const started = await engine.startAttempt({ viewer, actor, environmentId: 'env-a', taskId: 'task-a' });
  assert.equal(started.state, 'waitingTime');
  const run = runManager.getActiveRuns(actor)[0];
  assert.ok(run.economyEvidence.runtimeSnapshot.task, 'positive control: the run carries a snapshot');

  const context = engine._resolveWaitingRunContext({ actor, run });
  const composed = engine._findEnvironment('env-a');

  assert.notEqual(context.environment, composed, 'the snapshot environment is a rebuilt copy');
  assert.ok(context.environment.__libraryCharacterModifiers instanceof Map);
  assert.deepEqual([...context.environment.__libraryCharacterModifiers.keys()], ['str']);
  assert.deepEqual(context.environment.__libraryCharacterModifiers, composed.__libraryCharacterModifiers);
  assert.ok(context.environment.__libraryTools instanceof Map, 'the composed tool library is carried too');
  assert.deepEqual(context.environment.__libraryTools, composed.__libraryTools);
  assert.equal(Object.keys(context.environment).some(key => key.startsWith('__')), false, 'the libraries stay hidden');
});

test('a matured d100 drop row resolves its library modifier instead of misconfiguring', async () => {
  const evaluateCalls = [];
  const { engine, runManager, mature } = modifierWorld({ evaluateCalls });
  await engine.startAttempt({ viewer, actor, environmentId: 'env-a', taskId: 'task-a' });

  const result = await mature();

  assert.equal(result.completed.length, 1);
  assert.equal(result.completed[0].state, 'succeeded');
  assert.equal(runManager.getRunHistory(actor).length, 1);
  assert.ok(evaluateCalls.some(call => call.kind === 'characterModifier' && call.expression === '@str'), 'the modifier was applied');
});

test('a matured non-d100 run resolves an event that references a library modifier', async () => {
  const evaluateCalls = [];
  const task = timedTask({ resolutionMode: 'straight' });
  const event = {
    id: 'event-a',
    name: 'Rockfall',
    enabled: true,
    triggerChance: 100,
    characterModifiers: [modifierRef()]
  };
  const { engine, mature } = modifierWorld({ events: [event], task, evaluateCalls, slice: { resolutionMode: 'simple' } });
  await engine.startAttempt({ viewer, actor, environmentId: 'env-a', taskId: 'task-a' });

  const result = await mature();

  assert.equal(result.completed.length, 1);
  assert.notEqual(result.completed[0].state, 'misconfigured');
  assert.ok(evaluateCalls.some(call => call.kind === 'characterModifier' && call.expression === '@str'), 'the event modifier was applied');
});
