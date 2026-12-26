/**
 * What a run keeps of the items its start consumed (`gathering-and-harvesting` § Gathering
 * Consumed Requirements): a failed roll, a cancel and invalid-run cleanup return nothing, and each
 * history entry names what was consumed. The listing marks a task the gatherer cannot pay for, and
 * a task that consumes nothing starts as it always has. Every assertion reads stored state.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';
import { presentHistory } from '../src/ui/svelte/apps/journal/historyPresentation.js';

import { BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import { BAIT, consumedWorld } from './helpers/gatheringConsumedWorld.js';

const requirements = [{ options: [{ quantity: 1, match: BAIT }] }];
const items = [{ id: 'bait', quantity: 2, componentId: 'comp-bait' }];
const consumedOf = (run) => run.economyEvidence.consumed.items.map((entry) => entry.quantity);

test('a failed roll returns nothing, and its history names what the start consumed', async () => {
  const world = consumedWorld({ requirements, items, passes: false });
  const bait = world.world.actor.items[0];

  const started = await world.start();
  await world.execute(started);

  assert.equal(world.quantity(bait), 1);
  const [entry] = world.history();
  assert.equal(entry.status, 'failed');
  assert.deepEqual(consumedOf(entry), [1]);
});

test('a cancelled run returns nothing, and its history names what was consumed', async () => {
  const world = consumedWorld({ requirements, items, timed: true });
  const bait = world.world.actor.items[0];
  const started = await world.start();

  await world.world.engine.cancelVersionedRun({
    actor: world.world.actor,
    runId: started.runId,
    expectedRevision: world.run(started.runId).runRevision,
    executionGrant: { token: 'cancel' },
    requestId: 'request-cancel',
  });

  assert.equal(world.quantity(bait), 1);
  const [entry] = world.history();
  assert.equal(entry.status, 'cancelled');
  assert.deepEqual(consumedOf(entry), [1]);
});

test('invalid-run cleanup keeps a history entry naming what the start consumed', async () => {
  const world = consumedWorld({ requirements, items, passes: true, mode: 'routed' });
  const bait = world.world.actor.items[0];
  const started = await world.start();
  const { actor, runManager } = world.world;
  const container = structuredClone(actor.getFlag('fabricate', 'gatheringRuns'));
  container.active[started.runId].economyEvidence.runtimeSnapshot.check.routed.rollFormula = null;
  await actor.setFlag('fabricate', 'gatheringRuns', container);
  runManager.invalidateCache(actor);

  await world.execute(started);

  assert.equal(world.quantity(bait), 1);
  assert.equal(world.world.runManager.getActiveRuns(world.world.actor).length, 0);
  const [entry] = world.history();
  assert.equal(entry.status, 'cancelled');
  assert.equal(entry.executionJournal.intent.reason, 'misconfigured');
  assert.deepEqual(consumedOf(entry), [1]);
});

test("the Journal says invalid-run cleanup closed the run, not the player's cancel", async () => {
  const world = consumedWorld({ requirements, items, passes: true, mode: 'routed' });
  const started = await world.start();
  const { actor, runManager } = world.world;
  const container = structuredClone(actor.getFlag('fabricate', 'gatheringRuns'));
  container.active[started.runId].economyEvidence.runtimeSnapshot.check.routed.rollFormula = null;
  await actor.setFlag('fabricate', 'gatheringRuns', container);
  runManager.invalidateCache(actor);
  await world.execute(started);
  const journal = new RunJournalBuilder({
    gatheringRunSource: runManager,
    getSystem: () => ({ id: BLIND_SYSTEM_ID, name: 'Blind System' }),
    getGatheringTask: () => world.task(),
    localize: (key) => key,
    nowWorldTime: () => 0,
  });

  const [entry] = journal.buildListing({ actor, viewer: playerViewer }).history;

  const closed = presentHistory(entry, (key) => key.split('.').at(-1)).closed;
  assert.equal(closed, 'ClosedCleared');
});

test('the listing blocks a task the gatherer cannot pay for, naming what is short', async () => {
  const world = consumedWorld({
    requirements: [{ options: [{ quantity: 3, match: BAIT }] }],
    items,
  });

  const listing = await world.world.engine.listForActor({
    viewer: playerViewer,
    actor: world.world.actor,
  });

  const row = listing.environments[0].tasks[0];
  assert.equal(row.attemptable, false);
  const reason = row.blockedReasons.find((entry) => entry.code === 'CONSUMED_BLOCKED');
  assert.deepEqual(
    reason.data.missing.map(({ groupId, have, need }) => [groupId, have, need]),
    [['consumed-1', 2, 3]]
  );
});

test('a task that consumes nothing plans no consume effect and records no sources', async () => {
  const world = consumedWorld({ requirements: [], items });

  const started = await world.start();

  const stored = world.run(started.runId);
  assert.deepEqual(
    stored.executionJournal.effects.map((effect) => effect.effectId),
    ['economy']
  );
  assert.equal('consumed' in stored.economyEvidence, false);
  assert.equal('componentSourceActorUuids' in stored, false);
  assert.equal(world.quantity(world.world.actor.items[0]), 2);
});
