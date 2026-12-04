import test from 'node:test';
import assert from 'node:assert/strict';

import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import { SalvageRunManager } from '../src/systems/SalvageRunManager.js';
import { mergeHistoryFlag } from './helpers/journal-fixtures.js';
import { deletedKey, forEachDeletionForm, recordWrite } from './helpers/forcedDeletion.js';
import {
  insertTerminalRuns,
  assertCappedMostRecentFirst,
  RETENTION_LIMIT,
} from './helpers/run-history-retention.js';

function singleStepRecipe(suffix) {
  return {
    id: `recipe-${suffix}`,
    craftingSystemId: 'system-cap',
    getExecutionSteps: () => [{ id: `step-${suffix}`, name: 'Only Step' }],
  };
}

class FakeActor {
  constructor(name = 'Test Actor', { isOwner = true } = {}) {
    this.name = name;
    this.uuid = `Actor.${name.replace(/\s+/g, '-')}`;
    this._flags = {};
    // A real Foundry actor always answers this (issue 970).
    this.isOwner = isOwner;
  }

  getFlag(namespace, key) {
    return this._flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this._flags[namespace] = this._flags[namespace] || {};
    this._flags[namespace][key] = mergeHistoryFlag(this._flags[namespace][key], value);
    return this;
  }
}

function setupGlobals(worldTime = 1000) {
  let id = 0;
  globalThis.foundry = {
    utils: {
      randomID: () => `rid-${++id}`,
    },
  };
  globalThis.game = {
    user: { id: 'user-1' },
    time: { worldTime },
    actors: [],
  };
}

for (const Manager of [CraftingRunManager, SalvageRunManager]) {
  const terminal = (manager, actor, pending = false) => Manager === CraftingRunManager
    ? manager.recordFizzle(actor, { craftingSystemId: 'system', historySettlement: { consumption: pending ? 'pending' : 'complete', awards: 'complete' } })
    : manager.createRun(actor, { craftingSystemId: 'system', componentId: 'carrier', status: 'succeeded', historySettlement: { awards: pending ? 'pending' : 'complete' } });

  test(`${Manager.name}: stale pending cache and repeated settlement preserve settled evidence`, async () => {
    setupGlobals();
    const actor = new FakeActor('Coherence');
    actor.id = 'coherence';
    const first = new Manager();
    const other = new Manager();
    const pending = await terminal(first, actor, true);
    first.getRunHistory(actor);
    const receipt = { actorUuid: actor.uuid, itemUuid: `${actor.uuid}.Item.input`, quantity: 2, name: 'Captured', img: null };
    await other.settleHistory(actor, pending.id, { consumedIngredients: [receipt], createdResults: [receipt],
      historySettlement: { consumption: 'complete', awards: 'complete' } });
    const concurrent = await terminal(other, actor);
    const unrelated = await terminal(first, actor);
    const fresh = new Manager();
    const history = fresh.getRunHistory(actor);
    assert.deepEqual(new Set(history.map((run) => run.id)), new Set([pending.id, concurrent.id, unrelated.id]));
    assert.equal(history.length, 3);
    assert.equal(history.find((run) => run.id === pending.id).createdResults[0].quantity, 2);
    for (const awards of ['pending', 'complete']) {
      const repeated = await first.settleHistory(actor, pending.id, { createdResults: [], historySettlement: { awards } });
      assert.deepEqual(repeated.createdResults, [receipt]);
    }
  });

  test(`${Manager.name}: refused settlement leaves cached and reloaded history pending`, async () => {
    setupGlobals();
    const actor = new FakeActor('Refusal');
    actor.id = 'refusal';
    const manager = new Manager();
    const pending = await terminal(manager, actor, true);
    actor.setFlag = async () => undefined;
    await assert.rejects(manager.settleHistory(actor, pending.id, {
      historySettlement: { consumption: 'complete', awards: 'complete' }, createdResults: [],
    }), { code: 'HISTORY_EFFECT_UNCERTAIN' });
    for (const reader of [manager, new Manager()]) {
      const run = reader.getRun(actor, pending.id);
      assert.ok(Object.values(run.historySettlement).includes('pending'));
    }
  });
}

for (const failed of [false, true]) {
  test(`stage evidence is allowlisted before persistence and survives reload (failed=${failed})`, async () => {
    setupGlobals();
    const actor = new FakeActor(`Evidence ${failed}`);
    const manager = new CraftingRunManager();
    const run = await manager.createRun(actor, singleStepRecipe('evidence'));
    const secret = 'PRIVATE_CONFIG_SENTINEL';
    const payload = {
      resolutionSnapshot: { kind: 'ingredients', mode: 'routedByIngredients', formula: secret, dc: secret },
      presentationSnapshot: { name: 'Captured', description: 'Purpose', gmOnly: secret },
      currencySpends: [{ unit: 'gp', amount: 2, config: secret }],
      essenceSpend: { labels: { sun: 'Sun' }, private: secret, carriers: [{
        actorUuid: 'Actor.source', itemUuid: 'Actor.source.Item.carrier', quantity: 1,
        name: null, img: null, flags: secret,
        contributions: [{ essenceId: 'sun', amount: 2, macro: secret }],
      }] },
    };
    if (failed) await manager.completeStepFailure(actor, run, 0, 'Failed', payload);
    else await manager.completeStepSuccess(actor, run, 0, payload);
    const restored = new CraftingRunManager().getRunHistory(actor)[0];
    assert.equal(JSON.stringify(actor._flags).includes(secret), false);
    assert.equal(restored.steps[0].essenceSpend.carriers[0].name, null);
    assert.deepEqual(restored.steps[0].currencySpends, [{ unit: 'gp', amount: 2 }]);
    payload.essenceSpend.carriers[0].contributions[0].amount = 100;
    assert.equal(restored.steps[0].essenceSpend.carriers[0].contributions[0].amount, 2);
  });
}

test('a legacy-contract run strips executed evaluation metadata from completed stage evidence', async () => {
  setupGlobals();
  const actor = new FakeActor('Legacy evidence');
  const manager = new CraftingRunManager();
  const run = await manager.createRun(actor, singleStepRecipe('legacy-evaluation'));
  assert.equal(Object.hasOwn(run, 'lifecycleVersion'), false, 'an unstamped run is legacy');
  await manager.completeStepSuccess(actor, run, 0, {
    resolutionSnapshot: { kind: 'check', mode: 'simple', product: 'sum', direction: 'over' },
    lastCheckResult: { success: true, data: { total: 17, product: 'sum', direction: 'over' } },
  });
  const restored = new CraftingRunManager().getRunHistory(actor)[0];
  assert.deepEqual(restored.steps[0].resolutionSnapshot, { kind: 'check', mode: 'simple' });
});

test('startup phantom pruning retains native invoked work requiring settlement', async () => {
  setupGlobals();
  const actor = new FakeActor('Native recovery');
  actor.id = 'native-recovery';
  game.actors = [actor];
  const manager = new CraftingRunManager();
  const recipe = singleStepRecipe('recovery');
  const run = await manager.createRun(actor, recipe);
  run.steps[0].historySettlement = { consumption: 'complete', awards: 'pending' };
  await manager.updateRun(actor, run);
  const fresh = new CraftingRunManager();
  assert.equal(await fresh.pruneInstantaneousActiveRuns(() => recipe), 0);
  assert.equal(fresh.getActiveRun(actor, run.id).steps[0].historySettlement.awards, 'pending');
});

test('CraftingRunManager: create/advance/cancel flow moves active run into history', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Runner');
  const recipe = {
    id: 'recipe-1',
    craftingSystemId: 'system-1',
    getExecutionSteps: () => [
      { id: 'step-1', name: 'Step One' },
      { id: 'step-2', name: 'Step Two' },
    ],
  };

  const run = await manager.createRun(actor, recipe, [actor], 'user-1');
  assert.equal(run.status, 'inProgress');
  assert.equal(run.currentStepIndex, 0);
  assert.equal(run.steps.length, 2);

  const progressed = await manager.completeStepSuccess(actor, run, 0, {});
  assert.equal(progressed.status, 'inProgress');
  assert.equal(progressed.currentStepIndex, 1);
  assert.equal(progressed.steps[0].status, 'succeeded');
  assert.equal(progressed.steps[1].status, 'inProgress');

  await manager.cancelRun(actor, run.id);
  const active = manager.getActiveRuns(actor);
  assert.equal(active.length, 0);

  const history = manager.getRunHistory(actor);
  assert.equal(history.length, 1);
  assert.equal(history[0].status, 'cancelled');
  assert.equal(history[0].currentStepIndex, null);
});

test('CraftingRunManager persists explicit lifecycle v1 state and exact current-step selections', async () => {
  setupGlobals(1000);
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Versioned crafter');
  const recipe = {
    id: 'recipe-versioned',
    craftingSystemId: 'system-1',
    getExecutionSteps: () => [
      {
        id: 'step-1',
        name: 'Choose ingredients',
        ingredientSets: [{ id: 'sunward', ingredients: [{ componentId: 'herb', quantity: 2 }] }],
      },
    ],
  };

  const run = await manager.createRun(actor, recipe, [actor], 'user-1', {
    lifecycleVersion: 1,
    runRevision: 99,
    pauseState: { pausedAt: 10, remainingSeconds: 20 },
    pausedDurationSeconds: 99,
  });
  assert.equal(run.lifecycleVersion, 1);
  assert.equal(run.runRevision, 0);
  assert.equal(run.completionMode, 'manual');
  assert.equal(run.pausedDurationSeconds, 0);
  assert.equal(run.pauseState, undefined);
  assert.equal('lifecycleVersion' in (await manager.createRun(actor, singleStepRecipe('legacy'))), false);

  const selectedRequirementSnapshot = {
    id: 'sunward',
    name: 'Sunward route',
    ingredients: [
      { componentId: 'herb', quantity: 2 },
      { tagId: 'fresh', quantity: 1 },
      { essenceId: 'solar', quantity: 3 },
      { currency: { unit: 'gp', amount: 5 } },
    ],
  };
  const updated = await manager.setStepSelectionPlan(
    actor,
    run.id,
    0,
    {
      selectedIngredientSetId: 'sunward',
      ingredientOptionOverrides: { herbs: { optionIndex: 1, heldItemId: 'Item.herb' } },
      ingredientEssenceAllocation: {
        stepId: 'step-1',
        ingredientSetId: 'sunward',
        allocation: { 'Actor.source.Item.herb': 2 },
      },
      selectedRequirementSnapshot,
    },
    { expectedRevision: 0 }
  );

  assert.equal(updated.runRevision, 1);
  assert.deepEqual(updated.steps[0].selectionPlan, {
    selectedIngredientSetId: 'sunward',
    ingredientOptionOverrides: { herbs: { optionIndex: 1, heldItemId: 'Item.herb' } },
    ingredientEssenceAllocation: {
      stepId: 'step-1',
      ingredientSetId: 'sunward',
      allocation: { 'Actor.source.Item.herb': 2 },
    },
  });
  assert.deepEqual(updated.steps[0].selectedRequirementSnapshot, selectedRequirementSnapshot);

  manager.invalidateCache(actor.id);
  assert.deepEqual(manager.getActiveRun(actor, run.id).steps[0].selectionPlan, updated.steps[0].selectionPlan);
});

test('CraftingRunManager refuses a route change without its matching snapshot before mutating', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Route guard');
  const run = await manager.createRun(actor, singleStepRecipe('routes'), [actor], 'user-1', {
    lifecycleVersion: 1,
  });
  await manager.setStepSelectionPlan(actor, run.id, 0, {
    selectedIngredientSetId: 'a', selectedRequirementSnapshot: { id: 'a', ingredientGroups: [] },
  }, { expectedRevision: 0 });
  const before = structuredClone(manager.getActiveRun(actor, run.id));
  for (const snapshot of [undefined, null, { id: 'a' }]) {
    await assert.rejects(() => manager.setStepSelectionPlan(actor, run.id, 0, {
      selectedIngredientSetId: 'b', selectedRequirementSnapshot: snapshot,
    }, { expectedRevision: 1 }), (error) => error.code === 'INVALID_SELECTION_SNAPSHOT');
    assert.deepEqual(manager.getActiveRun(actor, run.id), before);
    manager.invalidateCache(actor.id);
    assert.deepEqual(manager.getActiveRun(actor, run.id), before);
  }
});

test('CraftingRunManager persists journal transitions and recovery blocks cancellation', async () => {
  setupGlobals(1000);
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Journal crafter');
  const run = await manager.createRun(actor, singleStepRecipe('journal'), [actor], 'user-1', {
    lifecycleVersion: 1,
  });
  const plan = {
    operationId: 'operation-1',
    requestId: 'request-1',
    baseRunRevision: 0,
    intent: { stepIndex: 0 },
    effects: [{ effectId: 'consume', kind: 'consumeItems', planned: { quantity: 1 } }],
  };

  await manager.updateExecutionJournal(actor, run.id, { type: 'plan', plan });
  await manager.updateExecutionJournal(actor, run.id, {
    type: 'effectApplying',
    effectId: 'consume',
  });
  const recovery = await manager.updateExecutionJournal(actor, run.id, {
    type: 'reconstructAfterReload',
  });

  assert.equal(recovery.executionJournal.status, 'recoveryRequired');
  assert.equal(recovery.runRevision, 3);
  await assert.rejects(
    () => manager.cancelRun(actor, run.id),
    (error) => error.code === 'EXECUTION_RECOVERY_REQUIRED'
  );
  assert.equal(manager.getActiveRun(actor, run.id).status, 'inProgress');
});

test('CraftingRunManager admits only the matching planned operation through execution mutations', async () => {
  setupGlobals(1000);
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Operation crafter');
  const run = await manager.createRun(actor, singleStepRecipe('operation'), [actor], 'user-1', {
    lifecycleVersion: 1,
  });
  const planned = await manager.updateExecutionJournal(actor, run.id, {
    type: 'plan',
    plan: {
      operationId: 'operation-1',
      requestId: 'request-1',
      baseRunRevision: 0,
      intent: { stepIndex: 0 },
      effects: [{ effectId: 'stage', kind: 'executeCraftingStage', planned: null }],
    },
  });
  const applying = await manager.updateExecutionJournal(actor, run.id, {
    type: 'effectApplying',
    effectId: 'stage',
  });

  await assert.rejects(
    () =>
      manager.markStepInProgress(actor, applying, 0, {
        expectedRevision: applying.runRevision,
        executionOperationId: 'wrong-operation',
      }),
    (error) => error.code === 'EXECUTION_OPERATION_MISMATCH'
  );
  await assert.rejects(
    () =>
      manager.markStepInProgress(actor, applying, 0, {
        expectedRevision: planned.runRevision,
        executionOperationId: 'operation-1',
      }),
    (error) => error.code === 'STALE_RUN_REVISION'
  );

  const progressed = await manager.markStepInProgress(actor, applying, 0, {
    expectedRevision: applying.runRevision,
    executionOperationId: 'operation-1',
  });
  assert.equal(progressed.runRevision, 3);
});

test('CraftingRunManager freezes and resumes v1 gates while preserving legacy world-time behavior', async () => {
  setupGlobals(1000);
  const actor = new FakeActor('Paused crafter');
  const manager = new CraftingRunManager();
  const run = await manager.createRun(actor, singleStepRecipe('paused'), [actor], 'user-1', {
    lifecycleVersion: 1,
    completionMode: 'worldTime',
  });
  await manager.markStepWaitingForTime(actor, run, 0, { minutes: 2 });

  game.time.worldTime = 1030;
  const paused = await manager.pauseRun(actor, run.id, { expectedRevision: 1 });
  assert.deepEqual(paused.pauseState, { pausedAt: 1030, remainingSeconds: 90 });
  assert.equal(paused.runRevision, 2);
  await assert.rejects(
    () => manager.markStepInProgress(actor, paused, 0),
    (error) => error.code === 'RUN_PAUSED'
  );

  await manager.processWorldTime(5000);
  assert.equal(manager.getActiveRun(actor, run.id).status, 'waitingTime');

  game.time.worldTime = 1130;
  const resumed = await manager.resumeRun(actor, run.id, { expectedRevision: 2 });
  assert.equal(resumed.steps[0].timeGate.availableAt, 1220);
  assert.equal(resumed.pausedDurationSeconds, 100);
  assert.equal(resumed.pauseState, null);
  assert.equal(resumed.runRevision, 3);
  // The container persists through a MERGING flag write, which never removes a key deleted from a
  // nested object.
  manager.invalidateCache(actor.id);
  assert.equal(manager.getActiveRun(actor, run.id).pauseState, null);
  const repaused = await manager.pauseRun(actor, run.id, { expectedRevision: 3 });
  assert.deepEqual(repaused.pauseState, { pausedAt: 1130, remainingSeconds: 90 });

  await assert.rejects(
    () => manager.setCompletionMode(actor, run.id, 'manual', { expectedRevision: 2 }),
    (error) => error.code === 'STALE_RUN_REVISION'
  );
});

test('CraftingRunManager leaves matured v1 gates untouched and lists only authoritative auto candidates', async () => {
  setupGlobals(1000);
  const actor = new FakeActor('Due crafter');
  game.actors = [actor];
  const manager = new CraftingRunManager();
  const current = await manager.createRun(actor, singleStepRecipe('current-due'), [actor], 'user-1', {
    lifecycleVersion: 1,
    completionMode: 'worldTime',
  });
  await manager.markStepWaitingForTime(actor, current, 0, { minutes: 1 });
  const legacy = await manager.createRun(actor, singleStepRecipe('legacy-due'), [actor], 'user-1');
  await manager.markStepWaitingForTime(actor, legacy, 0, { minutes: 1 });

  await manager.processWorldTime(1060);
  manager.invalidateCache(actor.id);
  assert.equal(manager.getActiveRun(actor, current.id).status, 'waitingTime');
  assert.equal(manager.getActiveRun(actor, current.id).runRevision, 1);
  assert.equal(manager.getActiveRun(actor, legacy.id).status, 'inProgress');
  assert.deepEqual(
    manager.listDueVersionedRuns(1060).map(({ actor: dueActor, ...candidate }) => ({
      actorUuid: dueActor.uuid,
      ...candidate,
    })),
    [
      {
        actorUuid: actor.uuid,
        runId: current.id,
        expectedRevision: 1,
        componentSourceActorUuids: [actor.uuid],
        maximumAttempts: 1,
      },
    ]
  );
});

const byText = (a, b) => a.localeCompare(b);

test('CraftingRunManager lists a matured v1 run for the scan unless exactly one clause skips it', async () => {
  setupGlobals(1000);
  const actor = new FakeActor('Skip table crafter');
  game.actors = [actor];
  const manager = new CraftingRunManager();
  const rows = [
    ['manual completion', (run) => (run.completionMode = 'manual')],
    ['a pause', (run) => (run.pauseState = { pausedAt: 1000, remainingSeconds: 10 })],
    ['a status other than waitingTime', (run) => (run.status = 'inProgress')],
    ['a stage with no time gate', (run) => delete run.steps[0].timeGate],
    ['an uncommitted journal', (run) => (run.executionJournal = { status: 'planned' })],
    ['an unsupported contract', (run) => (run.lifecycleVersion = 99)],
  ];
  const control = await manager.createRun(
    actor,
    singleStepRecipe('skip-control'),
    [actor],
    'user-1',
    {
      lifecycleVersion: 1,
      completionMode: 'worldTime',
    }
  );
  await manager.markStepWaitingForTime(actor, control, 0, { minutes: 1 });
  const skipped = new Map();
  for (const [label, breakIt] of rows) {
    const run = await manager.createRun(
      actor,
      singleStepRecipe(`skip-${skipped.size}`),
      [actor],
      'user-1',
      {
        lifecycleVersion: 1,
        completionMode: 'worldTime',
      }
    );
    await manager.markStepWaitingForTime(actor, run, 0, { minutes: 1 });
    const container = manager._getContainer(actor);
    breakIt(container.active[run.id]);
    await manager._persist(actor, container);
    skipped.set(run.id, label);
  }
  const owing = await manager.createRun(actor, singleStepRecipe('skip-owed'), [actor], 'user-1', {
    lifecycleVersion: 1,
    completionMode: 'worldTime',
  });
  await manager.markStepWaitingForTime(actor, owing, 0, { minutes: 1 });
  skipped.set(owing.id, 'an owed award pick');

  const dueIds = (blocks) => manager.listDueVersionedRuns(1060, blocks).map((c) => c.runId);
  assert.deepEqual(
    dueIds((run) => run.id === owing.id).sort(byText),
    [control.id],
    'only the control'
  );
  assert.deepEqual(
    dueIds(undefined).sort(byText),
    [control.id, owing.id].sort(byText),
    'owed pick defaults off'
  );
  assert.deepEqual(
    manager.listDueVersionedRuns(1059, () => false),
    [],
    'the gate has not passed'
  );
});

test('CraftingRunManager allows a paused v1 run to be cancelled', async () => {
  setupGlobals(1000);
  const actor = new FakeActor('Cancelled paused crafter');
  const manager = new CraftingRunManager();
  const run = await manager.createRun(actor, singleStepRecipe('cancel-paused'), [actor], 'user-1', {
    lifecycleVersion: 1,
  });
  await manager.markStepWaitingForTime(actor, run, 0, { minutes: 2 });
  await manager.pauseRun(actor, run.id, { expectedRevision: 1 });

  const cancelled = await manager.cancelRun(actor, run.id);

  assert.equal(cancelled.status, 'cancelled');
  assert.equal(manager.getActiveRun(actor, run.id), null);
});

test('CraftingRunManager rejects a v1 update built from a stale manager cache', async () => {
  setupGlobals(1000);
  const actor = new FakeActor('Concurrent crafter');
  const firstManager = new CraftingRunManager();
  const secondManager = new CraftingRunManager();
  const created = await firstManager.createRun(
    actor,
    singleStepRecipe('concurrent'),
    [actor],
    'user-1',
    { lifecycleVersion: 1 }
  );
  const staleRun = secondManager.getActiveRun(actor, created.id);

  await firstManager.setCompletionMode(actor, created.id, 'worldTime', { expectedRevision: 0 });
  staleRun.status = 'waitingTime';

  await assert.rejects(
    () => secondManager.updateRun(actor, staleRun),
    (error) => error.code === 'STALE_RUN_REVISION'
  );
  secondManager.invalidateCache();
  assert.equal(secondManager.getActiveRun(actor, created.id).completionMode, 'worldTime');
  assert.equal(secondManager.getActiveRun(actor, created.id).status, 'inProgress');
});

/** An actor whose `setFlag` calls are counted, for proving a refusal dispatched no write. */
function countingActor(name) {
  const actor = new FakeActor(name);
  actor.id = name.toLowerCase().replaceAll(/\s+/g, '-');
  actor.writes = 0;
  const setFlag = actor.setFlag.bind(actor);
  actor.setFlag = async (...args) => {
    actor.writes += 1;
    return setFlag(...args);
  };
  return actor;
}

test('CraftingRunManager refuses to archive a held v1 copy the stored run has advanced past', async () => {
  setupGlobals(1000);
  const actor = countingActor('Stale archiver');
  const holder = new CraftingRunManager();
  const held = await holder.createRun(actor, singleStepRecipe('held'), [actor], 'user-1', {
    lifecycleVersion: 1,
  });
  await new CraftingRunManager().setCompletionMode(actor, held.id, 'worldTime', {
    expectedRevision: 0,
  });
  actor.writes = 0;

  await assert.rejects(
    () => holder.completeRun(actor, held, 'succeeded'),
    (error) => error.code === 'STALE_RUN_REVISION'
  );
  assert.equal(actor.writes, 0, 'the refusal dispatches no flag write');
  const stored = new CraftingRunManager().getActiveRun(actor, held.id);
  assert.equal(stored.completionMode, 'worldTime', 'the completion mode is preserved');
  assert.equal(stored.runRevision, 1);
});

test('CraftingRunManager refuses to overlay a stale cached v1 run, then retries from the document', async () => {
  setupGlobals(1000);
  const actor = countingActor('Stale cache');
  const stale = new CraftingRunManager();
  const first = await stale.createRun(actor, singleStepRecipe('cached'), [actor], 'user-1', {
    lifecycleVersion: 1,
  });
  await new CraftingRunManager().setCompletionMode(actor, first.id, 'worldTime', {
    expectedRevision: 0,
  });
  const stored = structuredClone(actor._flags);
  actor.writes = 0;

  await assert.rejects(
    () => stale.createRun(actor, singleStepRecipe('second'), [actor], 'user-1'),
    (error) => error.code === 'STALE_RUN_REVISION'
  );
  assert.equal(actor.writes, 0, 'the refusal dispatches no flag write');
  assert.deepEqual(actor._flags, stored, 'the flag is unchanged');

  // The refusal invalidated the stale cache, so the retry reads the stored revision.
  const second = await stale.createRun(actor, singleStepRecipe('second'), [actor], 'user-1');
  const reread = new CraftingRunManager();
  assert.equal(reread.getActiveRun(actor, first.id).runRevision, 1, 'no revision regressed');
  assert.equal(reread.getActiveRun(actor, first.id).completionMode, 'worldTime');
  assert.ok(reread.getActiveRun(actor, second.id), 'the retried run is stored');
});

test('CraftingRunManager preserves unsupported lifecycle records and refuses mutations without writes', async () => {
  setupGlobals(1000);
  const actor = new FakeActor('Future crafter');
  actor._flags.fabricate = {
    'fabricate.craftingRuns': {
      active: {
        future: {
          id: 'future',
          lifecycleVersion: 2,
          craftingSystemId: 'system-future',
          recipeId: 'recipe-future',
          status: 'waitingTime',
          currentStepIndex: 0,
          pauseState: { futureShape: true },
          executionJournal: { futureJournal: true },
          steps: [
            {
              stepId: 'step-1',
              status: 'waitingTime',
              timeGate: { initiatedAt: 0, requiredSeconds: 10, availableAt: 10 },
              selectionPlan: { futureSelection: true },
            },
          ],
        },
      },
      history: [
        {
          id: 'future-history',
          lifecycleVersion: 2,
          craftingSystemId: 'system-future',
          recipeId: 'recipe-future',
          status: 'futureTerminal',
          futureState: { opaque: ['keep-me'] },
        },
      ],
    },
  };
  const originalContainer = structuredClone(actor._flags.fabricate['fabricate.craftingRuns']);
  let writes = 0;
  const originalSetFlag = actor.setFlag.bind(actor);
  actor.setFlag = async (...args) => {
    writes += 1;
    return originalSetFlag(...args);
  };
  game.actors = [actor];
  const manager = new CraftingRunManager();

  await manager.processWorldTime(1000);
  await manager.removeRunsForSystem('system-future');
  await manager.cleanupInvalidRuns(new Set(), new Set());
  await manager.removeRunsForRecipes(['recipe-future']);
  assert.equal(await manager.pruneInstantaneousActiveRuns(() => singleStepRecipe('future')), 0);
  assert.equal(manager.getActiveRun(actor, 'future').status, 'waitingTime');
  await assert.rejects(
    () => manager.cancelRun(actor, 'future'),
    (error) => error.code === 'UNSUPPORTED_LIFECYCLE_VERSION'
  );
  assert.equal(writes, 0);
  assert.equal(manager.getActiveRun(actor, 'future').lifecycleVersion, 2);
  assert.deepEqual(actor._flags.fabricate['fabricate.craftingRuns'], originalContainer);
});

test('CraftingRunManager: getRun and history limit helpers work for active + historical entries', async () => {
  setupGlobals(2000);
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Reader');
  const recipe = {
    id: 'recipe-2',
    craftingSystemId: 'system-2',
    getExecutionSteps: () => [{ id: 'step-1', name: 'Only Step' }],
  };

  const runA = await manager.createRun(actor, recipe, [actor], 'user-1');
  await manager.cancelRun(actor, runA.id);

  const runB = await manager.createRun(actor, recipe, [actor], 'user-1');
  const activeLookup = manager.getRun(actor, runB.id);
  assert.equal(activeLookup?.id, runB.id);
  assert.equal(activeLookup?.status, 'inProgress');

  const historyLookup = manager.getRun(actor, runA.id);
  assert.equal(historyLookup?.id, runA.id);
  assert.equal(historyLookup?.status, 'cancelled');

  const limitedHistory = manager.getRunHistory(actor, 1);
  assert.equal(limitedHistory.length, 1);
});

test('CraftingRunManager.completeRun never archives a duplicate history id (legacy zombie twin)', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Zombie');

  const recipe = singleStepRecipe('z');
  const run = await manager.createRun(actor, recipe, [actor], 'user-1');
  // First completion archives it to history and clears it from active.
  await manager.completeRun(actor, run, 'succeeded');
  assert.equal(manager.getRunHistory(actor).length, 1);
  assert.equal(manager.getActiveRuns(actor).length, 0);

  // Simulate a legacy zombie: the same run still lingering in active while its
  // twin is already in history. Completing it must NOT add a second history row.
  const container = manager._getContainer(actor);
  container.active[run.id] = run;
  await actor.setFlag('fabricate', 'fabricate.craftingRuns', container);
  manager.invalidateCache(actor.id);

  const warnings = [];
  const original = console.warn;
  console.warn = (msg) => warnings.push(String(msg));
  try {
    await manager.completeRun(actor, run, 'succeeded');
  } finally {
    console.warn = original;
  }

  const history = manager.getRunHistory(actor);
  assert.equal(history.length, 1, 'no duplicate history entry was archived');
  assert.deepEqual(
    history.map((r) => r.id),
    [run.id]
  );
  assert.equal(manager.getActiveRuns(actor).length, 0, 'the zombie is still cleared from active');
  assert.ok(
    warnings.some((w) => w.includes(run.id) && w.includes('already in history')),
    'a warning names the un-archived duplicate'
  );
});

// Foundry's setFlag performs a RECURSIVE MERGE that never removes keys deleted from an object, so a
// run removed from `active` would linger in the stored flag and resurrect on reload.
class MergeActor {
  constructor(name = 'Merge') {
    this.id = `id-${name}`;
    this.name = name;
    this.uuid = `Actor.${name}`;
    this._stored = null; // the persisted craftingRuns container
    this.setFlagCalls = [];
  }

  getFlag(_scope, key) {
    return String(key).endsWith('craftingRuns') ? this._stored : undefined;
  }

  async setFlag(scope, key, value) {
    recordWrite(this.setFlagCalls, value, { scope, key, value });
    // Merge `active` (never deletes an omitted run), replace `history` (array replace).
    const active = { ...(this._stored?.active ?? {}) };
    for (const [id, run] of Object.entries(value?.active ?? {})) {
      const deleted = deletedKey(id, run);
      if (deleted !== null) delete active[deleted];
      else active[id] = run;
    }
    this._stored = {
      active,
      history: Array.isArray(value?.history) ? value.history : (this._stored?.history ?? []),
    };
    return this;
  }
}

// The V13 write list for one create-then-complete (issue 1842 characterisation).
function persistWriteGolden(run) {
  const terminal = { ...run, status: 'succeeded', finishedAt: 1000, currentStepIndex: null };
  const write = (value) => ({ scope: 'fabricate', key: 'fabricate.craftingRuns', value });
  return [
    write({ active: { [run.id]: run }, history: [] }),
    write({ active: { [`-=${run.id}`]: null }, history: [terminal] }),
  ];
}

forEachDeletionForm('CraftingRunManager._persist deletes removed active runs from the stored flag (setFlag merge cannot)', async (deletion) => {
  setupGlobals();
  deletion.apply();
  const manager = new CraftingRunManager();
  const actor = new MergeActor();

  const run = await manager.createRun(actor, singleStepRecipe('m'), [actor], 'user-1');
  assert.ok(actor._stored.active[run.id], 'the new run persisted into the stored active map');
  const golden = persistWriteGolden(JSON.parse(JSON.stringify(run)));

  // Simulate a reload: drop the in-memory cache so completion re-reads the flag.
  manager.invalidateCache();
  await manager.completeRun(actor, run, 'succeeded');

  assert.deepEqual(actor.setFlagCalls, deletion.expect(golden));
  deletion.assertOperators(actor.setFlagCalls, 1);
  assert.ok(
    !actor._stored.active[run.id],
    'the completed run is actually removed from the stored active map (not just in memory)'
  );
  assert.equal(Object.keys(actor._stored.active).length, 0, 'no stale active run lingers');
  assert.equal(actor._stored.history.length, 1, 'the run is archived to history exactly once');
  assert.ok(
    actor._stored.history.some((entry) => entry.id === run.id),
    'terminal evidence survives the same write that removed the active key'
  );
});

test('CraftingRunManager.removeRunsForSystem purges active and history entries for the system', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Multi');
  globalThis.game.actors = [actor];

  const recipeA = {
    id: 'recipe-a',
    craftingSystemId: 'sys-doomed',
    getExecutionSteps: () => [{ id: 'a-1', name: 'A' }],
  };
  const recipeB = {
    id: 'recipe-b',
    craftingSystemId: 'sys-keep',
    getExecutionSteps: () => [{ id: 'b-1', name: 'B' }],
  };

  const doomedActive = await manager.createRun(actor, recipeA, [actor], 'user-1');
  const keepActive = await manager.createRun(actor, recipeB, [actor], 'user-1');

  const doomedHistorySource = await manager.createRun(actor, recipeA, [actor], 'user-1');
  await manager.cancelRun(actor, doomedHistorySource.id);

  const keepHistorySource = await manager.createRun(actor, recipeB, [actor], 'user-1');
  await manager.cancelRun(actor, keepHistorySource.id);

  await manager.removeRunsForSystem('sys-doomed');

  const active = manager.getActiveRuns(actor);
  assert.deepEqual(
    active.map((r) => r.id),
    [keepActive.id]
  );
  assert.equal(manager.getRun(actor, doomedActive.id), null);

  const history = manager.getRunHistory(actor);
  assert.equal(history.length, 1);
  assert.equal(history[0].craftingSystemId, 'sys-keep');
});

test('CraftingRunManager.removeRunsForSystem is a no-op when no runs match', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Untouched');
  globalThis.game.actors = [actor];

  const recipe = {
    id: 'recipe-only',
    craftingSystemId: 'sys-stable',
    getExecutionSteps: () => [{ id: 's', name: 'S' }],
  };
  const run = await manager.createRun(actor, recipe, [actor], 'user-1');

  await manager.removeRunsForSystem('sys-other');

  assert.deepEqual(
    manager.getActiveRuns(actor).map((r) => r.id),
    [run.id]
  );
});

test('CraftingRunManager: retention limit caps craftingRuns.history at 50, discarding the oldest (most-recent-first)', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('CraftCap');

  const insertedIds = await insertTerminalRuns(RETENTION_LIMIT + 1, async (i) => {
    const run = await manager.createRun(actor, singleStepRecipe(i), [actor], 'user-1');
    await manager.cancelRun(actor, run.id);
    return run.id;
  });

  const history = manager.getRunHistory(actor);
  assert.equal(history.length, RETENTION_LIMIT);
  // The 51st insertion discards the oldest entry.
  assert.equal(
    history.some((run) => run.id === insertedIds[0]),
    false
  );
  assertCappedMostRecentFirst(assert, history, insertedIds);
});

test('CraftingRunManager: retention limit does not truncate craftingRuns.history at exactly 50', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('CraftExact');

  const insertedIds = await insertTerminalRuns(RETENTION_LIMIT, async (i) => {
    const run = await manager.createRun(actor, singleStepRecipe(i), [actor], 'user-1');
    await manager.cancelRun(actor, run.id);
    return run.id;
  });

  const history = manager.getRunHistory(actor);
  assert.equal(history.length, RETENTION_LIMIT);
  // The 50th insertion does NOT truncate: the oldest entry is retained.
  assert.equal(
    history.some((run) => run.id === insertedIds[0]),
    true
  );
  assertCappedMostRecentFirst(assert, history, insertedIds);
});

test('CraftingRunManager: retention cap holds across completeStepSuccess and completeStepFailure terminal paths', async () => {
  const terminalPaths = {
    completeStepSuccess: (manager, actor, run) => manager.completeStepSuccess(actor, run, 0, {}),
    completeStepFailure: (manager, actor, run) =>
      manager.completeStepFailure(actor, run, 0, 'check failed'),
  };

  for (const [label, finish] of Object.entries(terminalPaths)) {
    setupGlobals();
    const manager = new CraftingRunManager();
    const actor = new FakeActor(`Craft-${label}`);

    const insertedIds = await insertTerminalRuns(RETENTION_LIMIT + 1, async (i) => {
      const run = await manager.createRun(actor, singleStepRecipe(i), [actor], 'user-1');
      await finish(manager, actor, run);
      return run.id;
    });

    const history = manager.getRunHistory(actor);
    assert.equal(
      history.length,
      RETENTION_LIMIT,
      `${label} should cap history at ${RETENTION_LIMIT}`
    );
    assertCappedMostRecentFirst(assert, history, insertedIds);
  }
});

test('CraftingRunManager: discardRun removes from active WITHOUT archiving to history', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Discarder');
  actor.id = 'disc-1';

  const run = await manager.createRun(actor, singleStepRecipe('d'), [actor], 'user-1');
  assert.equal(manager.getActiveRuns(actor).length, 1);

  const discarded = await manager.discardRun(actor, run.id);
  assert.equal(discarded?.id, run.id, 'returns the discarded run');
  assert.equal(manager.getActiveRuns(actor).length, 0, 'removed from active');
  assert.equal(
    manager.getRunHistory(actor).length,
    0,
    'NOT archived to history (unlike cancelRun)'
  );

  assert.equal(await manager.discardRun(actor, 'no-such-id'), null, 'unknown id returns null');
});

// Spec 002 (Data Models) "CraftingRun Requirements" invariants --------- Rule 4: `finishedAt` is
// required for terminal statuses (`succeeded`, `failed`, `cancelled`) and must be absent for
// non-terminal statuses (`inProgress`, `waitingTime`).
const TERMINAL_PATHS = {
  succeeded: (manager, actor, run) => manager.completeStepSuccess(actor, run, 0, {}),
  failed: (manager, actor, run) => manager.completeStepFailure(actor, run, 0, 'check failed'),
  cancelled: (manager, actor, run) => manager.cancelRun(actor, run.id),
};

test('CraftingRunManager: finishedAt is present, finite, and captures the completion world-time on every terminal transition (spec 002 rule 4)', async () => {
  for (const [expectedStatus, finish] of Object.entries(TERMINAL_PATHS)) {
    // Distinct create vs finish world-times: a finishedAt equal to the finish
    // time (not the start time) proves it is written AT the terminal transition,
    // so this fails if finishedAt were set prematurely at createRun.
    setupGlobals(1000);
    const manager = new CraftingRunManager();
    const actor = new FakeActor(`Terminal-${expectedStatus}`);

    const run = await manager.createRun(actor, singleStepRecipe(expectedStatus), [actor], 'user-1');
    assert.equal(run.finishedAt, undefined, 'finishedAt is absent while the run is in progress');
    assert.equal(run.startedAt, 1000, 'startedAt captures the creation world-time');

    const finishTime = 4321;
    globalThis.game.time.worldTime = finishTime;
    const finished = await finish(manager, actor, run);

    assert.equal(finished.status, expectedStatus, 'the run reached the expected terminal status');
    assert.notEqual(finished.finishedAt, undefined, `${expectedStatus} run has a finishedAt`);
    assert.ok(Number.isFinite(finished.finishedAt), 'finishedAt is a finite number');
    assert.equal(
      finished.finishedAt,
      finishTime,
      'finishedAt captures the completion world-time, not the start time'
    );

    // The archived history copy must preserve finishedAt so downstream duration /
    // finish-time ordering never reads undefined off a terminal run.
    const archived = manager.getRun(actor, run.id);
    assert.equal(archived.status, expectedStatus, 'the archived run is the terminal run');
    assert.equal(archived.finishedAt, finishTime, 'the history entry preserves finishedAt');
  }
});

test('CraftingRunManager: finishedAt is absent on createRun and stays absent across non-terminal transitions (spec 002 rule 4)', async () => {
  setupGlobals(1000);
  const manager = new CraftingRunManager();
  const actor = new FakeActor('NonTerminal');

  const twoStepTimed = {
    id: 'recipe-nt',
    craftingSystemId: 'system-nt',
    getExecutionSteps: () => [
      { id: 'nt-1', name: 'First', timeRequirement: { hours: 1 } },
      { id: 'nt-2', name: 'Second' },
    ],
  };

  // createRun -> inProgress
  const run = await manager.createRun(actor, twoStepTimed, [actor], 'user-1');
  assert.equal(run.status, 'inProgress');
  assert.equal(run.finishedAt, undefined, 'no finishedAt at creation (non-terminal)');

  // markStepWaitingForTime -> waitingTime (the other non-terminal status)
  await manager.markStepWaitingForTime(actor, run, 0, { hours: 1 });
  assert.equal(run.status, 'waitingTime');
  assert.equal(run.finishedAt, undefined, 'no finishedAt while blocked on elapsed time');

  // resume + intermediate step success -> inProgress on the next step
  globalThis.game.time.worldTime = 1000 + 3600;
  await manager.markStepInProgress(actor, run, 0);
  const intermediate = await manager.completeStepSuccess(actor, run, 0, {});
  assert.equal(intermediate.status, 'inProgress', 'a non-final step keeps the run in progress');
  assert.equal(intermediate.currentStepIndex, 1, 'the run advanced to the next step');
  assert.equal(
    intermediate.finishedAt,
    undefined,
    'no finishedAt after an intermediate (non-terminal) step succeeds'
  );
});

test('CraftingRunManager: currentStepIndex is null for terminal statuses and non-null while active (spec 002 rule 2)', async () => {
  for (const [expectedStatus, finish] of Object.entries(TERMINAL_PATHS)) {
    setupGlobals(1000);
    const manager = new CraftingRunManager();
    const actor = new FakeActor(`Idx-${expectedStatus}`);

    const run = await manager.createRun(
      actor,
      singleStepRecipe(`idx-${expectedStatus}`),
      [actor],
      'user-1'
    );
    assert.equal(run.currentStepIndex, 0, 'an active run points at its current step (non-null)');

    const finished = await finish(manager, actor, run);
    assert.equal(finished.status, expectedStatus);
    assert.equal(
      finished.currentStepIndex,
      null,
      `${expectedStatus} run clears currentStepIndex to null`
    );
  }
});

test('CraftingRunManager: a terminal run finishing at world time 0 records finishedAt=0 (present, not absent) (spec 002 rule 4)', async () => {
  // Precision guard: world time 0 is a valid, PRESENT finish timestamp.
  setupGlobals(0);
  const manager = new CraftingRunManager();
  const actor = new FakeActor('ZeroTime');

  const run = await manager.createRun(actor, singleStepRecipe('zero'), [actor], 'user-1');
  const finished = await manager.cancelRun(actor, run.id);

  assert.equal(finished.status, 'cancelled');
  assert.equal(finished.finishedAt, 0, 'finishedAt is the numeric timestamp 0');
  assert.notEqual(
    finished.finishedAt,
    undefined,
    'zero is present, distinct from an absent finishedAt'
  );
  assert.ok(
    Number.isFinite(finished.finishedAt),
    'finishedAt is a finite number even at world time 0'
  );
});

test('CraftingRunManager: recordFizzle archives a failed recipe-less entry straight to history', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Fizzler');

  const entry = await manager.recordFizzle(actor, {
    craftingSystemId: 'system-alc',
    userId: 'user-9',
  });

  assert.equal(entry.isFizzle, true, 'the entry is marked as a fizzle');
  assert.equal(entry.recipeId, null, 'a fizzle references no recipe');
  assert.equal(entry.status, 'failed', 'a fizzle is a failed attempt');
  assert.equal(entry.craftingSystemId, 'system-alc');
  assert.equal(entry.userId, 'user-9');
  assert.deepEqual(entry.steps, [], 'a fizzle carries no step/signature data');
  assert.equal(
    manager.getActiveRuns(actor).length,
    0,
    'a fizzle never enters the active container'
  );
  const history = manager.getRunHistory(actor);
  assert.equal(history.length, 1, 'the fizzle is recorded in history');
  assert.equal(history[0].id, entry.id);
});

test('CraftingRunManager plans a recipe-less v1 fizzle in history before effects', async () => {
  setupGlobals(1000);
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Versioned fizzle');
  const entry = await manager.planVersionedFizzle(actor, {
    craftingSystemId: 'system-alc',
    userId: 'user-1',
    componentSourceActorUuids: ['Actor.source'],
    operationId: 'fizzle-operation',
    requestId: 'fizzle-request',
    effects: [{ effectId: 'consume-1', kind: 'consumeAlchemyItem', planned: { quantity: 1 } }],
  });

  assert.equal(entry.lifecycleVersion, 1);
  assert.equal(entry.recipeId, null);
  assert.equal(entry.executionJournal.status, 'planned');
  assert.equal(entry.executionJournal.effects[0].phase, 'planned');
  assert.equal(entry.runRevision, 0);
  assert.equal(manager.getActiveRun(actor, entry.id), null);
  assert.equal(manager.getRun(actor, entry.id).id, entry.id);

  const duplicate = await manager.planVersionedFizzle(actor, {
    craftingSystemId: 'system-alc',
    operationId: 'fizzle-operation',
    requestId: 'fizzle-request',
    effects: [],
  });
  assert.equal(duplicate.id, entry.id);
  assert.equal(manager.getRunHistory(actor).length, 1);
});

test('CraftingRunManager reconstructs applying v1 journals only under an explicit recovery scope', async () => {
  setupGlobals(1000);
  const actor = new FakeActor('Recovery crafter');
  game.actors = [actor];
  const manager = new CraftingRunManager();
  const active = await manager.createRun(
    actor,
    singleStepRecipe('recovery-active'),
    [actor],
    'user-1',
    { lifecycleVersion: 1 }
  );
  await manager.updateExecutionJournal(actor, active.id, {
    type: 'plan',
    plan: {
      operationId: 'active-operation',
      requestId: 'active-request',
      baseRunRevision: 0,
      intent: { stepIndex: 0 },
      effects: [{ effectId: 'consume', kind: 'consumeItems', planned: null }],
    },
  });
  await manager.updateExecutionJournal(actor, active.id, {
    type: 'effectApplying',
    effectId: 'consume',
  });
  const history = await manager.planVersionedFizzle(actor, {
    craftingSystemId: 'system-1',
    operationId: 'history-operation',
    requestId: 'history-request',
    effects: [{ effectId: 'dead-end', kind: 'recordAlchemyDeadEnd', planned: null }],
  });
  await manager.updateExecutionJournal(actor, history.id, {
    type: 'effectApplying',
    effectId: 'dead-end',
  });

  const observer = new CraftingRunManager();
  const beforeObservation = structuredClone(actor.flags);
  assert.equal(observer.getActiveRun(actor, active.id).executionJournal.status, 'planned');
  assert.equal(observer.getRun(actor, history.id).executionJournal.status, 'planned');
  assert.deepEqual(actor.flags, beforeObservation);
  await assert.rejects(
    () => observer.reconstructVersionedExecutions(),
    (error) => error.code === 'INVALID_RECOVERY_SCOPE'
  );
  await assert.rejects(
    () =>
      observer.reconstructVersionedExecutions({
        operationId: 'active-operation',
        orphaned: true,
      }),
    (error) => error.code === 'INVALID_RECOVERY_SCOPE'
  );

  const explicit = await observer.reconstructVersionedExecutions({
    operationId: 'active-operation',
  });
  assert.deepEqual(explicit, {
    success: true,
    scope: 'operation',
    operationId: 'active-operation',
    inspected: 1,
    reconstructed: 1,
    runs: [
      {
        actorUuid: actor.uuid,
        runId: active.id,
        status: 'inProgress',
        runRevision: 3,
        journalStatus: 'recoveryRequired',
      },
    ],
  });
  observer.invalidateCache(actor.id);
  assert.equal(observer.getRun(actor, history.id).executionJournal.status, 'planned');
  assert.deepEqual(observer.getRun(actor, history.id).executionJournal.effects[0].planned, null);

  const orphaned = await observer.reconstructVersionedExecutions({ orphaned: true });
  assert.equal(orphaned.scope, 'orphaned');
  assert.equal(orphaned.operationId, null);
  assert.equal(orphaned.inspected, 1);
  assert.equal(orphaned.reconstructed, 1);
  assert.equal(orphaned.runs[0].runId, history.id);
  assert.equal(orphaned.runs[0].journalStatus, 'recoveryRequired');
});

test('CraftingRunManager: recordFizzle records unconditionally (no showAttemptHistoryToPlayers gate)', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Fizzler2');

  await manager.recordFizzle(actor, { craftingSystemId: 'system-alc' });
  await manager.recordFizzle(actor, { craftingSystemId: 'system-alc' });

  assert.equal(
    manager.getRunHistory(actor).length,
    2,
    'every fizzle is recorded regardless of any player-visibility setting'
  );
});

test('CraftingRunManager: cleanupInvalidRuns keeps a fizzle on a valid system, prunes it on a removed system', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('FizzleCleanup');
  actor.id = 'fizzle-cleanup';
  globalThis.game.actors = [actor];

  const kept = await manager.recordFizzle(actor, { craftingSystemId: 'system-live' });
  const dropped = await manager.recordFizzle(actor, { craftingSystemId: 'system-gone' });

  // Only `system-live` remains valid; no recipe ids are valid (a fizzle is
  // recipe-less), so a naive recipe-keyed prune would drop BOTH.
  await manager.cleanupInvalidRuns(new Set(), new Set(['system-live']));

  const history = manager.getRunHistory(actor);
  assert.equal(history.length, 1, 'the fizzle on the removed system is pruned');
  assert.equal(history[0].id, kept.id, 'the fizzle on a still-valid system survives');
  assert.ok(
    !history.some((run) => run.id === dropped.id),
    'the removed-system fizzle is gone'
  );
});

// Issue 970: both startup cleanup passes run on EVERY client and write directly to actor documents
// (there is no GM relay).
test('CraftingRunManager: the startup cleanup passes skip actors this client cannot write', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const mine = new FakeActor('MyCharacter');
  mine.id = 'mine';
  const theirs = new FakeActor('SomeoneElse', { isOwner: false });
  theirs.id = 'theirs';
  globalThis.game.actors = [mine, theirs];

  const myFizzle = await manager.recordFizzle(mine, { craftingSystemId: 'system-gone' });
  const theirFizzle = await manager.recordFizzle(theirs, { craftingSystemId: 'system-gone' });

  await manager.cleanupInvalidRuns(new Set(), new Set(['system-live']));

  assert.equal(manager.getRunHistory(mine).length, 0, 'my own stale entry is cleaned');
  assert.deepEqual(
    manager.getRunHistory(theirs).map((run) => run.id),
    [theirFizzle.id],
    'a character I do not own is left entirely alone'
  );
  assert.ok(myFizzle.id, 'sanity: the owned fixture really did record an entry');
});

test('CraftingRunManager: pruneInstantaneousActiveRuns skips actors this client cannot write', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const mine = new FakeActor('MyCrafter');
  mine.id = 'mine';
  const theirs = new FakeActor('TheirCrafter', { isOwner: false });
  theirs.id = 'theirs';
  globalThis.game.actors = [mine, theirs];

  const recipe = {
    id: 'recipe-instant',
    name: 'Instant',
    craftingSystemId: 'system-1',
    getExecutionSteps: () => [{ id: 'implicit-step', name: 'Only Step' }],
  };
  await manager.createRun(mine, recipe, []);
  await manager.createRun(theirs, recipe, []);

  const pruned = await manager.pruneInstantaneousActiveRuns(() => recipe);

  assert.equal(pruned, 1, 'only the owned actor’s phantom run is counted');
  assert.equal(manager.getActiveRuns(mine).length, 0, 'my phantom run is pruned');
  assert.equal(
    manager.getActiveRuns(theirs).length,
    1,
    'a character I do not own keeps its run rather than triggering a refused write'
  );
});

test('CraftingRunManager: pruneInstantaneousActiveRuns removes single-step no-time runs, keeps the rest', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Pruner');
  actor.id = 'prune-1';
  globalThis.game.actors = [actor];

  const instant = {
    id: 'r-instant',
    craftingSystemId: 's',
    getExecutionSteps: () => [{ id: 's1', name: 'Only' }],
  };
  const timed = {
    id: 'r-timed',
    craftingSystemId: 's',
    getExecutionSteps: () => [{ id: 's1', name: 'Only', timeRequirement: { hours: 1 } }],
  };
  const multi = {
    id: 'r-multi',
    craftingSystemId: 's',
    getExecutionSteps: () => [{ id: 's1' }, { id: 's2' }],
  };
  const unknown = {
    id: 'r-unknown',
    craftingSystemId: 's',
    getExecutionSteps: () => [{ id: 's1' }],
  };

  await manager.createRun(actor, instant, [actor], 'u');
  await manager.createRun(actor, timed, [actor], 'u');
  await manager.createRun(actor, multi, [actor], 'u');
  await manager.createRun(actor, unknown, [actor], 'u');
  assert.equal(manager.getActiveRuns(actor).length, 4);

  const byId = { 'r-instant': instant, 'r-timed': timed, 'r-multi': multi };
  const pruned = await manager.pruneInstantaneousActiveRuns((id) => byId[id] ?? null);

  assert.equal(pruned, 1, 'only the single-step no-time run is pruned');
  const remaining = manager
    .getActiveRuns(actor)
    .map((r) => r.recipeId)
    .sort();
  assert.deepEqual(
    remaining,
    ['r-multi', 'r-timed', 'r-unknown'],
    'time-gated, multi-step, and unknown-recipe runs are kept'
  );
});

test('startup phantom pruning preserves zero-duration v1 manual runs and receipts while removing a legacy phantom', async () => {
  setupGlobals();
  const actor = new FakeActor('Rejoining crafter');
  actor.id = 'rejoining-crafter';
  game.actors = [actor];
  const manager = new CraftingRunManager();
  const recipe = singleStepRecipe('instant-rejoin');
  const retained = [];
  for (const withReceipt of [false, true]) {
    const run = await manager.createRun(actor, recipe, [actor], 'user-1', { lifecycleVersion: 1 });
    await manager.setStepSelectionPlan(actor, run.id, 0, {
      selectedIngredientSetId: 'chosen',
      ingredientOptionOverrides: { metal: { optionIndex: 1, heldItemId: 'Item.silver' } },
      selectedRequirementSnapshot: { id: 'chosen', ingredients: [{ componentId: 'silver', quantity: 2 }] },
    }, { expectedRevision: 0 });
    if (withReceipt) {
      await manager.updateExecutionJournal(actor, run.id, {
        type: 'plan',
        plan: {
          operationId: 'retained-operation', requestId: 'retained-request', baseRunRevision: 1,
          intent: { stepIndex: 0 },
          effects: [{ effectId: 'consume', kind: 'consumeIngredients', planned: { quantity: 2 } }],
        },
      });
      await manager.updateExecutionJournal(actor, run.id, { type: 'effectApplying', effectId: 'consume' });
      await manager.updateExecutionJournal(actor, run.id, {
        type: 'effectApplied', effectId: 'consume', receipt: { itemUuid: 'Item.silver', quantity: 2 },
      });
    }
    retained.push(structuredClone(manager.getActiveRun(actor, run.id)));
  }
  const legacy = await manager.createRun(actor, recipe, [actor], 'user-1');
  const startupManager = new CraftingRunManager();
  assert.equal(await startupManager.pruneInstantaneousActiveRuns(() => recipe), 1);
  const reloaded = new CraftingRunManager();
  assert.equal(reloaded.getActiveRun(actor, legacy.id), null);
  assert.deepEqual(reloaded.getActiveRuns(actor), retained, 'selection, revision, manual preference and receipts survive the cleanup write');
  assert.deepEqual(reloaded.getRunHistory(actor), []);
});

test('startup phantom pruning preserves pending and paused v1 runs after authored timing is removed', async () => {
  setupGlobals();
  const actor = new FakeActor('Changed timing');
  actor.id = 'changed-timing';
  game.actors = [actor];
  const manager = new CraftingRunManager();
  const step = { id: 'timed-step', timeRequirement: { minutes: 2 } };
  const recipe = { id: 'timed-recipe', craftingSystemId: 'system-1', getExecutionSteps: () => [step] };
  for (const paused of [false, true]) {
    const run = await manager.createRun(actor, recipe, [actor], 'user-1', { lifecycleVersion: 1 });
    await manager.markStepWaitingForTime(actor, run, 0, step.timeRequirement);
    if (paused) await manager.pauseRun(actor, run.id, { expectedRevision: 1 });
  }
  const before = structuredClone(actor._flags);
  step.timeRequirement = null;
  game.time.worldTime += 5000;
  actor.setFlag = async () => assert.fail('current-only startup pruning must not write');
  const startupManager = new CraftingRunManager();
  const expectedRuns = manager.getActiveRuns(actor);
  assert.equal(await startupManager.pruneInstantaneousActiveRuns(() => recipe), 0);
  assert.deepEqual(startupManager.getActiveRuns(actor), expectedRuns);
  assert.deepEqual(actor._flags, before, 'persisted gates, pause state and revisions remain exact');
});

test('createRun snapshots each step\'s component ingredient requirements (issue 738)', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Snapshotter');
  const recipe = {
    id: 'recipe-req',
    craftingSystemId: 'system-1',
    getExecutionSteps: () => [
      {
        id: 'step-1',
        name: 'Forge',
        // Primary (first) ingredient set is snapshotted; component-backed
        // ingredients only (a tag/essence requirement carries no componentId).
        ingredientSets: [
          {
            ingredients: [
              { componentId: 'c-iron', quantity: 2 },
              { componentId: 'c-coal', quantity: 1 },
              { componentId: null, tag: 'flux' },
            ],
          },
          { ingredients: [{ componentId: 'c-alt', quantity: 5 }] },
        ],
      },
    ],
  };

  const run = await manager.createRun(actor, recipe, [actor], 'user-1');

  assert.deepEqual(run.steps[0].requirements, [
    { componentId: 'c-iron', quantity: 2 },
    { componentId: 'c-coal', quantity: 1 },
  ]);
});

test('createRun snapshots empty requirements for a step with no ingredient sets', async () => {
  setupGlobals();
  const manager = new CraftingRunManager();
  const actor = new FakeActor('Empty');
  const recipe = {
    id: 'recipe-empty',
    craftingSystemId: 'system-1',
    getExecutionSteps: () => [{ id: 'step-1', name: 'Only Step' }],
  };

  const run = await manager.createRun(actor, recipe, [actor], 'user-1');
  assert.deepEqual(run.steps[0].requirements, []);
});

function twoStageRecipe(id = 'recipe-native') {
  return {
    id,
    craftingSystemId: 'system-native',
    getExecutionSteps: () => [
      { id: 'stage-1', name: 'Stage One' },
      { id: 'stage-2', name: 'Stage Two' },
    ],
  };
}

async function uncertainCraftingRun(manager, actor, settlement = { consumption: 'uncertain', awards: 'pending' }) {
  const run = await manager.createRun(actor, twoStageRecipe(), [actor], 'user-1');
  run.steps[0].status = 'succeeded';
  run.steps[0].consumedIngredients = [{ actorUuid: actor.uuid, itemUuid: `${actor.uuid}.Item.ore`, quantity: 2, name: 'Ore', img: null }];
  run.steps[0].historySettlement = settlement;
  run.currentStepIndex = 1;
  return manager.updateRun(actor, run);
}

const nativeOptions = { disposition: 'abandoned', userId: 'gm-1', userName: null };

test('CraftingRunManager: Native Reconciliation closes a run whose uncertain stage is not the current one', async () => {
  setupGlobals();
  const actor = new FakeActor('Native Crafter');
  actor.id = 'native-crafter';
  const manager = new CraftingRunManager();
  const run = await uncertainCraftingRun(manager, actor);
  const before = JSON.parse(JSON.stringify(manager.getActiveRun(actor, run.id).steps));

  const result = await manager.reconcileUncertainRun(actor, run.id, nativeOptions);

  assert.equal(result.status, 'archived');
  const [entry] = new CraftingRunManager().getRunHistory(actor);
  assert.equal(entry.status, 'cancelled');
  assert.equal(entry.currentStepIndex, null);
  assert.deepEqual(entry.steps, before);
  assert.deepEqual(entry.gmReconciliation, { disposition: 'abandoned', userId: 'gm-1', userName: null, stepIndex: 0 });
  assert.equal(manager.findActiveRunForRecipe(actor, 'recipe-native'), null);
  const next = await manager.createRun(actor, twoStageRecipe(), [actor], 'user-1');
  assert.equal(manager.findActiveRunForRecipe(actor, 'recipe-native').id, next.id);
});

test('CraftingRunManager: Native Reconciliation records the uncertain stage, not the current one', async () => {
  setupGlobals();
  const actor = new FakeActor('Native Locator');
  actor.id = 'native-locator';
  const manager = new CraftingRunManager();
  const recipe = {
    ...twoStageRecipe('recipe-three'),
    getExecutionSteps: () => ['one', 'two', 'three'].map((id) => ({ id, name: id })),
  };
  const run = await manager.createRun(actor, recipe, [actor], 'user-1');
  run.steps[0].status = 'succeeded';
  run.steps[0].historySettlement = { consumption: 'complete', awards: 'complete' };
  run.steps[1].status = 'succeeded';
  run.steps[1].historySettlement = { consumption: 'uncertain', awards: 'pending' };
  run.currentStepIndex = 2;
  await manager.updateRun(actor, run);

  assert.equal((await manager.reconcileUncertainRun(actor, run.id, nativeOptions)).status, 'archived');
  assert.equal(new CraftingRunManager().getRunHistory(actor)[0].gmReconciliation.stepIndex, 1);
});

test('CraftingRunManager: Native Reconciliation refuses pending-only, versioned and repeated runs', async () => {
  setupGlobals();
  const actor = new FakeActor('Native Crafting Refusals');
  actor.id = 'native-crafting-refusals';
  const manager = new CraftingRunManager();
  const pending = await uncertainCraftingRun(manager, actor, { consumption: 'complete', awards: 'pending' });
  assert.deepEqual(await manager.reconcileUncertainRun(actor, pending.id, nativeOptions), { status: 'certain' });
  await manager.discardRun(actor, pending.id);

  const versioned = await manager.createRun(actor, twoStageRecipe('recipe-v1'), [actor], 'user-1', { lifecycleVersion: 1 });
  versioned.steps[0].historySettlement = { consumption: 'uncertain', awards: 'pending' };
  await manager.updateRun(actor, versioned);
  assert.equal(manager.getActiveRun(actor, versioned.id).steps[0].historySettlement.consumption, 'uncertain');
  assert.deepEqual(await manager.reconcileUncertainRun(actor, versioned.id, nativeOptions), { status: 'certain' });

  const uncertain = await uncertainCraftingRun(manager, actor);
  assert.equal((await manager.reconcileUncertainRun(actor, uncertain.id, nativeOptions)).status, 'archived');
  assert.deepEqual(await manager.reconcileUncertainRun(actor, uncertain.id, nativeOptions), { status: 'missing' });
  assert.equal(manager.getRunHistory(actor).filter((entry) => entry.id === uncertain.id).length, 1);
});

for (const Manager of [CraftingRunManager, SalvageRunManager]) {
  test(`${Manager.name}.nowWorldTime answers world time in seconds, 0 when Foundry holds none`, () => {
    setupGlobals(4321);
    const manager = new Manager();
    assert.equal(manager.nowWorldTime(), 4321);
    globalThis.game.time.worldTime = '75';
    assert.equal(manager.nowWorldTime(), 75);
    globalThis.game.time.worldTime = undefined;
    assert.equal(manager.nowWorldTime(), 0);
    delete globalThis.game.time;
    assert.equal(manager.nowWorldTime(), 0);
  });

  test(`${Manager.name}.nowWorldTime reads through _nowWorldTime, so a stub of it holds`, () => {
    setupGlobals(4321);
    const manager = new Manager();
    manager._nowWorldTime = () => 99;
    assert.equal(manager.nowWorldTime(), 99);
  });
}
