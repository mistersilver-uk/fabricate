/**
 * Gathering effect recovery through the real Journal run authority. A manual collect and a
 * world-time maturity of one run race for the run claim, so one settles it and its refund and
 * node restore land once; and the next GM's boot settles a refund the last GM's crash left.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createGatheringJournalRunOperations,
  createJournalRunCommandService,
  installGatheringJournalRunAuthority,
} from '../src/systems/journalRunCommands.js';

import { COST, TASK_ID, economyWorld } from './helpers/gatheringEconomyWorld.js';
import { crashAt, onlyRun, phases, reconstructorFor } from './helpers/gatheringEffectCrash.js';
import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';
import { sharedAuthorityWorld } from './helpers/sharedAuthorityWorld.js';

const POOL_MAX = 10;
const NODE_MAX = 2;
const HALF_REFUND = 1;
const GM = { id: 'gm', isGM: true };
// A timed d100 run that its event fails, so world time may finish it with no player check.
const FAILING = {
  timed: true,
  eventPolicy: 'failureWithEvent',
  policy: { failureStamina: 'half', failureDepletesNode: false },
};

/** Let every queued microtask and timer callback run, so a waiting request reaches its claim. */
async function settleTurns(turns = 20) {
  for (let turn = 0; turn < turns; turn += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/** The GM's command service and the engine's run authority over one economy world. */
function authorityWorld() {
  const economy = economyWorld(FAILING);
  const { world } = economy;
  const fixture = replicatedAuthorityFixture({ now: () => 1000 });
  const services = {};
  let sequence = 0;
  const operations = createGatheringJournalRunOperations({
    engine: world.engine,
    runManager: world.runManager,
    getService: () => services.gm,
    getUser: () => GM,
  });
  services.gm = createJournalRunCommandService({
    authority: fixture.authority,
    operations: { gathering: operations },
    currentUser: () => GM,
    activeGM: () => GM,
    getUser: () => GM,
    resolveUuid: async (uuid) => (uuid === world.actor.uuid ? world.actor : null),
    emit: () => {},
    randomId: () => `gm-${++sequence}`,
    timeoutMs: 2000,
    now: () => 1000,
    promptCheck: async () => ({ confirmed: true }),
    postRollHandoff: async () => ({ success: true }),
  });
  installGatheringJournalRunAuthority({
    engine: world.engine,
    service: services.gm,
    evaluatePreparedRunCheck: () => ({ engineEvaluated: true, success: true, data: {} }),
  });
  return { ...economy, service: services.gm };
}

/** Each terminal run record that landed, by the operation that wrote it. */
function countTerminalWrites({ world }) {
  const landed = [];
  const completeRun = world.runManager.completeRun;
  world.runManager.completeRun = async function counting(actor, run, ...rest) {
    const written = await completeRun.call(this, actor, run, ...rest);
    landed.push(written?.executionJournal?.operationId ?? null);
    return written;
  };
  return landed;
}

/**
 * Hold the first terminal run-record write until `hold` resolves, so a second request is in
 * flight while the first execution is part-way through its writes.
 */
function holdFirstTerminalWrite({ world }, hold) {
  const { actor } = world;
  const setFlag = actor.setFlag;
  let held = false;
  actor.setFlag = async function holding(...args) {
    if (!held && args[1] === 'gatheringRuns' && JSON.stringify(args[2]).includes('"refund"')) {
      held = true;
      await hold;
    }
    return setFlag.apply(this, args);
  };
}

async function startedTimedRun(economy) {
  const { world } = economy;
  const started = await world.engine.requestStart({
    actor: world.actor,
    environmentId: world.environments[0].id,
    taskId: TASK_ID,
    lifecycleVersion: 1,
    completionMode: 'worldTime',
  });
  assert.equal(started.success, true, JSON.stringify(started));
  world.clock.worldTime += 120;
  return onlyRun(economy);
}

function manualCollect(economy, run) {
  return economy.service.executeJournalRunCommand(
    {
      actorUuid: economy.world.actor.uuid,
      runType: 'gathering',
      runId: run.id,
      expectedRevision: run.runRevision,
      action: 'execute',
      payload: { trigger: 'manual' },
    },
    { interactive: false }
  );
}

for (const first of ['manual', 'worldTime']) {
  test(`a manual collect and world-time maturity settle once, ${first} first`, async () => {
    const economy = authorityWorld();
    const run = await startedTimedRun(economy);
    const landed = countTerminalWrites(economy);
    let release;
    holdFirstTerminalWrite(economy, new Promise((resolve) => (release = resolve)));

    const collect = () => manualCollect(economy, run);
    const mature = () => economy.world.engine.processWorldTime(economy.world.clock.worldTime);
    const racing = {};
    if (first === 'manual') racing.collected = collect();
    racing.matured = mature();
    racing.collected ??= collect();
    await settleTurns();
    release();
    const [collected, matured] = await Promise.all([racing.collected, racing.matured]);

    const settledBy = [
      collected?.terminal === true && collected.success === true,
      matured.completed.length === 1,
    ];
    assert.equal(settledBy.filter(Boolean).length, 1, JSON.stringify({ collected, matured }));
    assert.equal(landed.length, 1, 'one execution wrote the terminal record');
    assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND);
    assert.equal(economy.node().current, NODE_MAX);
    const settled = onlyRun(economy);
    assert.deepEqual(economy.effect(settled.id, 'refund').receipt, {
      refundedAmount: HALF_REFUND,
    });
    assert.equal(economy.world.runManager.getRunHistory(economy.world.actor).length, 1);
  });
}

test('bypassing the run claim lets both executions write the run, one over the other', async () => {
  const economy = economyWorld(FAILING);
  const started = await economy.start();
  const landed = countTerminalWrites(economy);
  const { actor } = economy.world;
  // Both executions pass their revision check before either terminal record lands.
  const setFlag = actor.setFlag;
  let waiting = 0;
  let releaseBoth;
  const both = new Promise((resolve) => (releaseBoth = resolve));
  actor.setFlag = async function gated(...args) {
    if (args[1] === 'gatheringRuns' && waiting < 2) {
      waiting += 1;
      if (waiting === 2) releaseBoth();
      await both;
    }
    return setFlag.apply(this, args);
  };
  economy.world.clock.worldTime += 120;
  const execute = (token) =>
    economy.world.engine.executeVersionedStage({
      actor,
      runId: started.runId,
      expectedRevision: started.run.runRevision,
      executionGrant: { token },
      requestId: `request-${token}`,
    });

  const outcomes = await Promise.allSettled([execute('manual'), execute('worldTime')]);

  assert.equal(landed.length, 2, 'both executions wrote a terminal record');
  assert.equal(new Set(landed).size, 2, 'under two operations, so the first record was lost');
  const statuses = new Set(outcomes.map((outcome) => outcome.status));
  assert.equal(statuses.size, 2, 'one execution failed part-way');
  // The refund's Pool Write Key still holds it to one: the loser's planned sequence is stale.
  assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND);
});

test("the next GM's boot settles the refund the last GM's crash left applying", async () => {
  const economy = economyWorld({ ...FAILING, passes: false, eventPolicy: null });
  const started = await economy.start();
  // Write 2 is `[economy applied, refund applying]`; the refund itself never runs.
  const crashed = crashAt(economy, { kind: 'journal', nth: 2, landed: true });
  void economy.execute(started);
  await crashed;
  assert.equal(economy.stamina().current, POOL_MAX - COST);

  const server = sharedAuthorityWorld();
  const successor = (id) =>
    server.realm(id, {
      getCurrentUser: () => ({ id, isGM: true }),
      getActiveGM: () => ({ id, active: true, isGM: true }),
      reconstructExecutions: reconstructorFor(economy.world),
    });
  assert.deepEqual(await successor('next-gm').bootstrapRecovery(), { success: true });
  assert.deepEqual(await successor('third-gm').bootstrapRecovery(), { success: true });

  const run = onlyRun(economy);
  assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND, 'refunded once');
  assert.equal(economy.node().current, NODE_MAX);
  assert.equal(run.executionJournal.status, 'recoveryRequired');
  assert.equal(phases(run).refund, 'applied');
  assert.equal(phases(run).results, 'planned', 'the awards are left for the GM');
});
