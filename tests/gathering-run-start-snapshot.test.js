import assert from 'node:assert/strict';
import test from 'node:test';

import {
  normalizeRunSnapshot,
  runResolutionMode,
  takeRunSnapshot,
} from '../src/systems/gatheringRunSnapshot.js';

import { blindLibraryTask, makeBlindWorld } from './helpers/gathering-blind-runs.js';
import { routedRoll } from './helpers/gathering.js';
import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';
import { keysDeep, snapshotWorld, startCheck } from './helpers/gatheringRunSnapshotWorld.js';

// Each edit fails the start roll of 18 against the live check: dc 30, an unrouted tier name.
function editCheckAfterStart(system) {
  system.gatheringCraftingCheck.routed.dc = 30;
  system.gatheringCraftingCheck.routed.relativeOutcomes[0].name = 'Copper';
  system.gatheringCraftingCheck.failureResultPolicy = 'never';
}

const nestedEnvironment = () => ({
  rules: { rewardLimit: 1, biome: { weight: 1 } },
  conditions: { weather: 'rain', detail: { wind: 1 } },
  events: [{ id: 'event-a', name: 'Wolves', enabled: true, outcome: { risk: 'low' } }],
});

function editEnvironmentInPlace(environment) {
  environment.rules.rewardLimit = 9;
  environment.rules.biome.weight = 9;
  environment.conditions.detail.wind = 9;
  environment.events[0].outcome.risk = 'high';
}

/** The run's resolved environment, before and after `edit`, as plain data. */
function resolvedEnvironmentAcross(engine, resolveRun, edit) {
  const read = () => {
    const { environment } = engine._resolveWaitingRunContext(resolveRun());
    return structuredClone({ ...environment, tasks: undefined });
  };
  const before = read();
  edit();
  return { before, after: read() };
}

const routedLibraryTask = () => ({
  ...blindLibraryTask({ nodeMax: null }),
  resolutionMode: 'routed',
  resultGroups: [
    {
      id: 'group-a',
      name: 'Iron',
      checkOutcomeIds: ['tier-Iron'],
      results: [{ id: 'r-a', componentId: 'comp-ore', quantity: 1 }],
    },
  ],
});

test('a targeted timed run resolves against the check, rules and mode it started with', async () => {
  const world = snapshotWorld();
  const started = await world.start();
  assert.equal(started.started, true);
  const snapshot = world.runManager.getActiveRuns(world.actor)[0].economyEvidence.runtimeSnapshot;
  assert.deepEqual(snapshot.check, startCheck(), 'the start snapshot carries the gathering check');
  assert.equal(snapshot.task.resolutionMode, 'routed');

  editCheckAfterStart(world.system);
  world.environment.tasks[0].resolutionMode = 'straight';
  const result = await world.mature();

  assert.equal(result.completed.length, 1);
  assert.equal(world.lastRun().status, 'succeeded');
  assert.equal(world.lastRun().checkResult.outcome, 'Iron');
});

test('a run whose snapshot predates the check fields resolves against the live check', async () => {
  const world = snapshotWorld();
  await world.start();
  await world.editStoredSnapshot((snapshot) => delete snapshot.check);

  world.system.gatheringCraftingCheck.routed.dc = 30;
  await world.mature();

  assert.equal(world.lastRun().status, 'failed');
});

test('a run with no snapshot resolves against the live task and check', async () => {
  const world = snapshotWorld();
  await world.runManager.createWaitingRun(
    world.actor,
    { craftingSystemId: 'system-a', environmentId: 'env-a', taskId: 'task-a' },
    { minutes: 1 }
  );
  world.system.gatheringCraftingCheck.routed.dc = 30;
  await world.mature();

  assert.equal(world.lastRun().status, 'failed');
});

test('a started run sends players no start snapshot', async () => {
  const world = snapshotWorld();
  const started = await world.start();
  assert.ok(!keysDeep(started).has('runtimeSnapshot'), 'the start result carries no snapshot');
  const listing = await world.engine.listForActor({ viewer: playerViewer, actor: world.actor });
  assert.ok(!keysDeep(listing).has('runtimeSnapshot'), 'the player listing carries no snapshot');
});

test('a versioned manual run prompts and resolves with the check it started with', async () => {
  const world = snapshotWorld({ timeRequirement: null });
  world.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async (_grant, context) => ({
      operationId: `${context.operation}-operation`,
      ...(context.operation === 'execute' && {
        resolvedCheckResult: {
          success: true,
          outcome: 'Iron',
          value: 18,
          data: { outcomeId: 'tier-Iron' },
        },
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
  const { craftingModifier, triggerFacts, captureAppliedModifier, ...checkConfig } =
    descriptor.privateEvaluation.checkConfig;
  assert.deepEqual(checkConfig, startCheck().routed);
  assert.equal(craftingModifier.activity, 'gathering', 'the check rolls its own modifiers');
  assert.deepEqual([triggerFacts, captureAppliedModifier], [true, true], 'its trigger facts too');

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
  const world = makeBlindWorld({
    tasks: [routedLibraryTask()],
    nodesEnabled: false,
    systemOverrides: { gatheringCraftingCheck: startCheck() },
    slice: { resolutionMode: 'routed' },
  });
  const started = await world.start();
  assert.equal(started.started, true);
  assert.ok(!keysDeep(started).has('runtimeSnapshot'), 'the start result carries no snapshot');
  const secret = Object.values(world.blindRecords())[0];
  assert.deepEqual(secret.snapshot.check, startCheck());
  assert.equal(secret.snapshot.task.resolutionMode, 'routed');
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

  assert.equal(world.runManager.getRunHistory(world.actor)[0].status, 'succeeded');
});

test('the snapshot reader upgrades an older snapshot and names the run mode', () => {
  const legacy = { task: { id: 'task-a', resolutionMode: 'routed' }, rules: {} };
  assert.equal(normalizeRunSnapshot(legacy).check, null);
  assert.equal(normalizeRunSnapshot(null), null);
  assert.equal(runResolutionMode(legacy, { resolutionMode: 'straight' }), 'routed');
  assert.equal(runResolutionMode(null, { resolutionMode: 'd100' }), 'd100');
});

test('a start snapshot shares no object with the live environment or system', () => {
  const environment = nestedEnvironment();
  const system = { gatheringCraftingCheck: startCheck() };
  const snapshot = takeRunSnapshot({ system, environment, task: { id: 'task-a' } });
  const taken = structuredClone(snapshot);
  editEnvironmentInPlace(environment);
  system.gatheringCraftingCheck.routed.dc = 30;
  assert.deepEqual(snapshot, taken);
});

test('in-place edits to the environment do not reach a targeted run', async () => {
  const world = snapshotWorld({ environment: nestedEnvironment() });
  await world.start();
  const { before, after } = resolvedEnvironmentAcross(
    world.engine,
    () => ({ actor: world.actor, run: world.runManager.getActiveRuns(world.actor)[0] }),
    () => editEnvironmentInPlace(world.environment)
  );
  assert.equal(before.rules.biome.weight, 1, 'positive control: the start rules were read');
  assert.deepEqual(after, before);
});

test('in-place edits to the environment do not reach a blind run', async () => {
  const world = makeBlindWorld({
    tasks: [routedLibraryTask()],
    nodesEnabled: false,
    slice: { resolutionMode: 'routed' },
  });
  Object.assign(world.environments[0], nestedEnvironment());
  world.systems[0].gatheringCraftingCheck = startCheck();
  await world.start();
  const { before, after } = resolvedEnvironmentAcross(
    world.engine,
    () => ({ actor: world.actor, run: world.engine._hydrateBlindWaitingRun(world.activeRun()) }),
    () => editEnvironmentInPlace(world.environments[0])
  );
  assert.equal(before.rules.rewardLimit, 1, 'positive control: the start rules were read');
  assert.deepEqual(after, before);
});

test('a run whose own start check is misconfigured clears at maturity', async () => {
  const world = snapshotWorld();
  await world.start();
  await world.editStoredSnapshot((snapshot) => {
    snapshot.check.routed.rollFormula = null;
  });
  const result = await world.mature();
  assert.equal(result.cleared[0].blockedReasons[0].code, 'TASK_MISCONFIGURED');
});

const fired = (id, effects) => ({
  id,
  condition: { type: 'rollTotal', operator: '>=', value: 1 },
  outcome: 'none',
  breakTools: false,
  ...effects,
});

/** A trigger world whose system slice is changed between start and execute. */
async function switchedAfterStart(options, change) {
  const economy = economyWorld({ passes: true, ...options });
  const started = await economy.start();
  const [, config] = [...economy.world.settings].find(([, value]) => value?.systems);
  change(Object.values(config.systems)[0].economy, economy);
  await economy.execute(started);
  return economy;
}

test("stamina switched off after start still settles a trigger against the start's charge", async () => {
  const triggers = [fired('back', { stamina: { mode: 'refundAll' } })];
  const economy = await switchedAfterStart({ triggers }, (slice) => {
    slice.stamina.enabled = false;
  });
  assert.equal(economy.stamina().current, 10, `the ${COST} charged come back`);
});

test('nodes switched off after start take no unit for a trigger', async () => {
  const triggers = [fired('dig', { depletesNode: true })];
  const options = { passes: false, depletionTiming: 'onSuccess', triggers };
  const economy = await switchedAfterStart(options, (slice) => {
    slice.nodes.enabled = false;
  });
  assert.equal(economy.node()?.current ?? 2, 2);
});

test('a trigger added after start does not fire on the run', async () => {
  const economy = await switchedAfterStart({ triggers: [] }, (_slice, { check }) => {
    check.simple.checkBreakage = { triggers: [fired('late', { stamina: { mode: 'refundAll' } })] };
  });
  assert.equal(economy.stamina().current, 10 - COST);
});

// A forced event follows the run's start snapshot: an edit after start neither throws nor
// changes what is forced, and only a run started after the edit reads it.
const QUAKE = { id: 'event-quake', name: 'Quake', dropRate: 0, enabled: true };
const FORCES = [fired('quake', { forceEventId: QUAKE.id })];
/** The events the stored record of run `runId` marks forced; a response never marks them. */
const forcedIds = (economy, runId) =>
  economy.world.actor.flags.fabricate.gatheringRuns.history
    .find((run) => run.id === runId)
    .checkResult.events.filter((event) => event.forced)
    .map(({ id }) => id);

for (const [edit, change] of [
  ['disabled', (library) => Object.assign(library.events[0], { enabled: false })],
  ['deleted', (library) => (library.events.length = 0)],
]) {
  test(`an event ${edit} after start is still forced on the run, and not on a later one`, async () => {
    const economy = economyWorld({ passes: true, events: [{ ...QUAKE }], triggers: FORCES });
    const started = await economy.start();
    const [, config] = [...economy.world.settings].find(([, value]) => value?.systems);
    change(Object.values(config.systems)[0]);
    await economy.execute(started);
    assert.deepEqual(forcedIds(economy, started.runId), [QUAKE.id]);
    const later = await economy.start({ token: 'later' });
    assert.equal((await economy.execute(later, { token: 'later-execute' })).success, true);
    assert.deepEqual(forcedIds(economy, later.runId), []);
  });
}

/** `snapshot` as a release before tier ids stored it: no routing marker, no ids on a set. */
function storedByName(snapshot) {
  snapshot.routing = null;
  for (const group of snapshot.task.resultGroups) group.checkOutcomeIds = [];
}

test('a targeted run started before tier ids routes by name at maturity', async () => {
  const world = snapshotWorld();
  await world.start();
  const container = structuredClone(world.actor.getFlag('fabricate', 'gatheringRuns'));
  for (const run of Object.values(container.active))
    storedByName(run.economyEvidence.runtimeSnapshot);
  await world.actor.setFlag('fabricate', 'gatheringRuns', container);
  world.runManager.invalidateCache?.(world.actor);
  const stored = world.runManager.getActiveRuns(world.actor)[0].economyEvidence.runtimeSnapshot;
  assert.deepEqual(stored.task.resultGroups[0].checkOutcomeIds, [], 'stored with no ids');
  await world.mature();
  assert.equal(world.lastRun().status, 'succeeded');
  assert.equal(world.lastRun().checkResult.outcome, 'Iron');
});

test('a blind run started before tier ids routes by name at maturity', async () => {
  const world = makeBlindWorld({
    tasks: [routedLibraryTask()],
    nodesEnabled: false,
    systemOverrides: { gatheringCraftingCheck: startCheck() },
    slice: { resolutionMode: 'routed' },
  });
  await world.start();
  const secret = Object.values(world.blindRecords())[0];
  storedByName(secret.snapshot);
  assert.deepEqual(
    Object.values(world.blindRecords())[0].snapshot.task.resultGroups[0].checkOutcomeIds,
    [],
    'stored with no ids'
  );
  routedRoll(true);
  try {
    await world.mature();
  } finally {
    delete globalThis.Roll;
  }
  assert.equal(world.runManager.getRunHistory(world.actor)[0].status, 'succeeded');
});
