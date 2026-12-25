/**
 * A GM's crash part-way through a gathering attempt, then the next GM's boot recovery. Recovery
 * settles the stamina and node writes each exactly once under their Pool Write Keys, and flags
 * every other interrupted effect for the GM. A crash is a write that never answers: the journal
 * keeps the phase it last persisted, as it would after a reload.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';
import { crashAt, onlyRun, phases, reconstructorFor } from './helpers/gatheringEffectCrash.js';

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

/** The next GM's boot recovery, through the reconstructor the authority runs. */
const recover = ({ world }) => reconstructorFor(world)({ orphaned: true });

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
  await recover(economy);

  const run = onlyRun(economy);
  assert.equal(run.executionJournal.status, 'committed');
  assert.equal(run.executionJournal.outcome.recovered, true);
  assert.equal(economy.stamina().current, POOL_MAX - COST);
  assert.equal(economy.node().current, NODE_MAX - 1);
  const { receipt } = economy.effect(run.id, 'economy');
  assert.deepEqual([receipt.stamina.charged, receipt.node.consumed], [COST, 1]);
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

  await recover(economy);

  assert.equal(onlyRun(economy).executionJournal.status, 'recoveryRequired');
  assert.equal(economy.stamina().current, POOL_MAX - 1, 'only the other write moved it');
});

/** A started run whose terminal commit crashed at `crash`, with its start settled. */
async function crashedTerminal(options, crash) {
  const economy = economyWorld({ timed: true, passes: false, ...FAILED_HALF, ...options });
  const started = await economy.start();
  const crashed = crashAt(economy, crash);
  void economy.execute(started);
  await crashed;
  return economy;
}

test('a terminal crash before the refund settles refund and restore, then flags the rest', async () => {
  // Write 2 is `[economy applied, refund applying]`.
  const economy = await crashedTerminal({}, { kind: 'journal', nth: 2, landed: true });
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
  assert.equal(economy.node().current, NODE_MAX);
  assert.deepEqual(economy.effect(run.id, 'refund').receipt, { refundedAmount: HALF_REFUND });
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
  assert.deepEqual(economy.effect(run.id, 'economy').receipt, { applied: true, recovered: true });
});
