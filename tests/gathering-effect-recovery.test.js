/**
 * A GM's crash part-way through a gathering attempt, then the next GM's boot recovery. Recovery
 * settles the stamina and node writes each exactly once under their Pool Write Keys, and flags
 * every other interrupted effect for the GM. A crash is a write that never answers: the journal
 * keeps the phase it last persisted, as it would after a reload.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createGatheringEffectRecovery,
  withGatheringEffectRecovery,
} from '../src/systems/gatheringEffectRecovery.js';

import { COST, TASK_ID, economyWorld } from './helpers/gatheringEconomyWorld.js';
import {
  bootRecovery,
  crashAt,
  onlyRun,
  phases,
  warningsDuring,
} from './helpers/gatheringEffectCrash.js';

const POOL_MAX = 10;
const NODE_MAX = 2;
const HALF_REFUND = 1;
const FAILED_HALF = { policy: { failureStamina: 'half', failureDepletesNode: false } };

/** Pool writes from now on: stamina flag writes and node pools written. */
function countPoolWrites(economy) {
  const { world } = economy;
  const counts = { stamina: 0, node: 0 };
  const nodeWrites = world.environmentStore.writes.length;
  const setFlag = world.actor.setFlag;
  world.actor.setFlag = async function counting(...args) {
    if (args[1] === 'gatheringState') counts.stamina += 1;
    return setFlag.apply(this, args);
  };
  return () => ({ ...counts, node: world.environmentStore.writes.length - nodeWrites });
}

/** The next GM's boot recovery, through the module's own run authority. */
const recover = ({ world }) => bootRecovery(world);

/** Run-record writes from now on. */
function countJournalWrites({ world }) {
  let count = 0;
  const setFlag = world.actor.setFlag;
  world.actor.setFlag = async function counting(...args) {
    if (args[1] === 'gatheringRuns') count += 1;
    return setFlag.apply(this, args);
  };
  return () => count;
}

async function crashedStart(options, crash) {
  const economy = economyWorld({ timed: true, ...options });
  const crashed = crashAt(economy, crash);
  void economy.start();
  await crashed;
  return economy;
}

test('a start that crashed before its pool writes spends each pool once at recovery', async () => {
  const economy = await crashedStart({}, { kind: 'journal', landed: true });
  assert.equal(phases(onlyRun(economy)).economy, 'applying', 'the plan landed, nothing else');
  assert.equal(economy.stamina().current, POOL_MAX);

  await recover(economy);
  const journalWrites = countJournalWrites(economy);
  const warnings = await warningsDuring(() => recover(economy));

  assert.equal(journalWrites(), 0, 'a committed run is not written again');
  assert.deepEqual(warnings, [], 'nor even attempted');
  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'committed');
  assert.equal(run.executionJournal.outcome.recovered, true);
  assert.equal(economy.stamina().current, POOL_MAX - COST);
  assert.equal(economy.node().current, NODE_MAX - 1);
  const { receipt } = economy.effect(run.id, 'economy');
  assert.deepEqual([receipt.stamina.charged, receipt.node.consumed], [COST, 1]);
  assert.deepEqual(receipt, await liveEconomyReceipt({}, false), 'as the live path writes it');
});

test('a start that crashed between its node and stamina writes spends only the stamina', async () => {
  const economy = await crashedStart({}, { kind: 'node', landed: true });
  assert.equal(economy.node().current, NODE_MAX - 1);
  assert.equal(economy.stamina().current, POOL_MAX);

  await recover(economy);

  assert.equal(economy.node().current, NODE_MAX - 1, 'the landed node is not taken again');
  assert.equal(economy.stamina().current, POOL_MAX - COST);
  assert.equal(onlyRun(economy).executionJournal.status, 'committed');
});

test('a start that crashed after both writes records them and writes no pool', async () => {
  const economy = await crashedStart({}, { kind: 'journal', nth: 2 });
  assert.equal(economy.stamina().current, POOL_MAX - COST);
  // The last receipt rides with the commit, so a journal never rests applied but uncommitted.
  assert.equal(phases(onlyRun(economy)).economy, 'applying');
  const writes = countPoolWrites(economy);

  await recover(economy);

  assert.deepEqual(writes(), { stamina: 0, node: 0 });
  assert.equal(economy.stamina().current, POOL_MAX - COST);
  assert.equal(economy.node().current, NODE_MAX - 1);
  assert.equal(onlyRun(economy).executionJournal.status, 'committed');
});

test('a recovered start is usable: its run then fails and settles as any other', async () => {
  const economy = await crashedStart(
    { ...FAILED_HALF, passes: false },
    { kind: 'journal', landed: true }
  );
  await recover(economy);
  const run = onlyRun(economy);
  const settled = await economy.execute({ runId: run.id, run });
  assert.equal(settled.state, 'failed');
  assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND);
  assert.equal(economy.node().current, NODE_MAX);
});

test('a pool another keyed write moved since the plan is left for the GM', async () => {
  const economy = await crashedStart({}, { kind: 'journal', landed: true });
  const { staminaService } = economy.world.richState;
  await staminaService.applyKeyedChange(economy.world.actor, {
    systemId: economy.world.systems[0].id,
    delta: -1,
    key: 'another-operation:economy:stamina',
    seq: 0,
  });

  const warnings = await warningsDuring(() => recover(economy));

  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'recoveryRequired');
  assert.equal(economy.stamina().current, POOL_MAX - 1, 'only the other write moved it');
  assert.deepEqual(
    warnings.map(([, details]) => details),
    [{ runId: run.id, code: 'RECOVERY_REQUIRED' }]
  );
});

test('a journal write that fails after the pool writes leaves them spent once', async () => {
  const economy = await crashedStart({}, { kind: 'journal', landed: true });
  const { actor } = economy.world;
  const setFlag = actor.setFlag;
  actor.setFlag = async function failingOnce(...args) {
    if (args[1] !== 'gatheringRuns') return setFlag.apply(this, args);
    actor.setFlag = setFlag;
    throw Object.assign(new Error('write refused'), { code: 'WRITE_REFUSED' });
  };

  const warnings = await warningsDuring(() => recover(economy));
  const writes = countPoolWrites(economy);
  await recover(economy);

  assert.deepEqual(writes(), { stamina: 0, node: 0 }, 'the second recovery writes no pool');
  assert.equal(economy.stamina().current, POOL_MAX - COST);
  assert.equal(economy.node().current, NODE_MAX - 1);
  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'recoveryRequired', 'the GM settles the record');
  assert.deepEqual(
    warnings.map(([, details]) => details),
    [{ runId: run.id, code: 'WRITE_REFUSED' }]
  );
});

/**
 * A started run whose terminal commit crashed at `crash`, with its start settled; `beforeExecute`
 * runs between the two.
 */
async function crashedTerminal(options, crash, beforeExecute = null) {
  const economy = economyWorld({ timed: true, passes: false, ...FAILED_HALF, ...options });
  const started = await economy.start();
  await beforeExecute?.(economy);
  const crashed = crashAt(economy, crash);
  void economy.execute(started);
  await crashed;
  return economy;
}

/** Another run's keyed write takes the node's last unit, so a doubled restore would show. */
async function takeLastUnit({ world, node }) {
  await world.richState.nodeService.applyKeyedNodeChange({
    scope: 'environment',
    environmentId: world.environments[0].id,
    taskId: TASK_ID,
    interactableRef: null,
    delta: -1,
    key: 'another-run:economy:node',
    seq: node().poolWriteSeq,
  });
}

test('a terminal crash before the refund settles refund and restore, then flags the rest', async () => {
  // Write 2 is `[economy applied, refund applying]`.
  const crash = { kind: 'journal', nth: 2, landed: true };
  const economy = await crashedTerminal({}, crash, takeLastUnit);
  assert.equal(economy.node().current, 0, 'both units are taken');
  assert.equal(economy.stamina().current, POOL_MAX - COST);

  await recover(economy);
  await recover(economy);

  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'recoveryRequired');
  assert.deepEqual(
    [phases(run).refund, phases(run).nodeRestore, phases(run).results],
    ['applied', 'applied', 'planned'],
    'the awards are never replayed'
  );
  assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND);
  assert.equal(economy.node().current, 1, 'one unit comes back, not two');
  assert.deepEqual(economy.effect(run.id, 'refund').receipt, { refundedAmount: HALF_REFUND });
});

/** The economy receipt the live path writes for the same run, with no crash. */
async function liveEconomyReceipt(options, terminal) {
  const economy = economyWorld({ timed: true, ...options });
  const started = await economy.start();
  if (terminal) await economy.execute(started);
  return economy.effect(started.runId, 'economy').receipt;
}

test('a restore that landed before the crash is not restored again', async () => {
  // Write 4, `[nodeRestore applied, results applying]`, never lands: the unit came back already.
  const economy = await crashedTerminal({}, { kind: 'journal', nth: 4 }, takeLastUnit);
  assert.equal(economy.node().current, 1);

  await recover(economy);
  await recover(economy);

  assert.equal(economy.node().current, 1, 'one unit came back, not two');
  const run = onlyRun(economy);
  assert.equal(phases(run).nodeRestore, 'applied');
  assert.deepEqual(economy.effect(run.id, 'nodeRestore').receipt, { restored: 1, remaining: 1 });
});

test("a terminal economy crash keeps the start's charge in its receipt and moves each pool once", async () => {
  const options = { passes: false, policy: { failureStamina: 'half', failureDepletesNode: true } };
  const economy = await crashedTerminal(options, { kind: 'journal', nth: 1, landed: true });
  assert.equal(phases(onlyRun(economy)).economy, 'applying');

  await recover(economy);
  await recover(economy);

  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'recoveryRequired');
  const { receipt } = economy.effect(run.id, 'economy');
  assert.equal(receipt.stamina.charged, COST);
  assert.deepEqual(receipt, await liveEconomyReceipt(options, true), 'as the live path writes it');
  assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND);
  assert.equal(economy.node().current, NODE_MAX - 1, 'the start took it and none comes back');
});

test('a run crashed in its awards keeps its one award through two recoveries', async () => {
  // Write 3, `[results applied, complications applying]`, never lands: the award was created.
  const economy = await crashedTerminal({ passes: true }, { kind: 'journal', nth: 3 });
  assert.equal(economy.world.created.length, 1);

  await recover(economy);
  await recover(economy);

  assert.equal(economy.world.created.length, 1, 'the award is never created again');
  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'recoveryRequired');
  assert.equal(phases(run).results, 'applying');
});

test('a terminal crash after the refund landed does not refund twice', async () => {
  // Write 3, `[refund applied, nodeRestore applying]`, never lands: the refund stays `applying`.
  const economy = await crashedTerminal({}, { kind: 'journal', nth: 3 });
  assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND);

  await recover(economy);

  assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND);
  assert.equal(economy.node().current, NODE_MAX);
  assert.equal(onlyRun(economy).executionJournal.status, 'recoveryRequired');
});

test('a crash during the awards moves no pool and leaves the run for the GM', async () => {
  // Write 4 is `[nodeRestore applied, results applying]`.
  const economy = await crashedTerminal({}, { kind: 'journal', nth: 4, landed: true });
  const writes = countPoolWrites(economy);

  await recover(economy);

  assert.deepEqual(writes(), { stamina: 0, node: 0 });
  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'recoveryRequired');
  assert.equal(phases(run).results, 'applying');
});

test("an opaque blind run's node is taken once at recovery under its record's key", async () => {
  const policy = { failureStamina: 'half', failureDepletesNode: true };
  const economy = await crashedTerminal(
    { selectionMode: 'blind', policy },
    { kind: 'journal', landed: true }
  );
  assert.deepEqual(economy.world.environments[0].nodeRuntime, {}, 'nothing taken yet');

  await recover(economy);
  await recover(economy);

  const [record] = Object.values(economy.world.blindRecords());
  assert.equal(economy.node().current, NODE_MAX - 1);
  assert.equal(economy.node().poolWriteKey, record.nodeWriteKey);
  assert.equal(economy.stamina().current, POOL_MAX - COST + HALF_REFUND);
  const run = onlyRun(economy);
  assert.deepEqual(economy.effect(run.id, 'economy').receipt, { applied: true });
});

test('a terminal opaque run whose blind record is gone is left for the GM', async () => {
  const policy = { failureStamina: 'half', failureDepletesNode: true };
  const economy = await crashedTerminal(
    { selectionMode: 'blind', policy },
    { kind: 'journal', landed: true }
  );
  await economy.world.blindStore.release(onlyRun(economy).id);

  await recover(economy);

  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'recoveryRequired');
  assert.equal(phases(run).economy, 'applying', 'nothing names the node to take');
  assert.deepEqual(economy.world.environments[0].nodeRuntime, {});
  assert.equal(economy.stamina().current, POOL_MAX - COST, 'and no refund is paid');
});

for (const [title, claimStillHeld] of [
  [
    'fails',
    async () => {
      throw new Error('unreachable');
    },
  ],
  ['answers nothing', async () => undefined],
]) {
  test(`a claim check that ${title} counts as a lost claim`, async () => {
    const economy = await crashedStart({}, { kind: 'journal', landed: true });
    const { runManager, richState, blindStore } = economy.world;
    const writes = countPoolWrites(economy);
    const journalWrites = countJournalWrites(economy);
    const recovery = withGatheringEffectRecovery(
      runManager,
      createGatheringEffectRecovery({
        getRunManager: () => runManager,
        getRichState: () => richState,
        getBlindStore: () => blindStore,
      })
    );

    assert.deepEqual(
      await recovery.reconstructVersionedExecutions({ orphaned: true, claimStillHeld }),
      { success: false, reason: 'claim-lost' }
    );
    assert.deepEqual(writes(), { stamina: 0, node: 0 });
    assert.equal(journalWrites(), 0);
  });
}
