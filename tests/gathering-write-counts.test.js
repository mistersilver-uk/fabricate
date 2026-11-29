/**
 * Sequential actor run-container writes of a versioned gathering execution. Each write is one
 * whole-container round trip on a hosted server, so the count is the contract (issue 3072): the
 * journal batches every transition with no world write between them, and an effect proven to write
 * nothing is recorded without invoking its seam.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GatheringDocumentActor,
  compendiumSourceItem,
  gatheringFixture,
  resolvedCheck,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const SOURCE_UUID = 'Compendium.fixture.materials.Item.scrap';
const SOURCES = {
  [SOURCE_UUID]: compendiumSourceItem({
    uuid: SOURCE_UUID,
    name: 'Scrap',
    img: 'icons/scrap.webp',
  }),
};
const COMPONENTS = [
  { id: 'scrap', name: 'Scrap', img: 'icons/scrap.webp', registeredItemUuid: SOURCE_UUID },
];

const awardingFixture = () =>
  gatheringFixture({
    mode: 'routed',
    components: COMPONENTS,
    resultGroups: [
      { id: 'yield', name: 'Yield', results: [{ id: 'r-win', componentId: 'scrap', quantity: 2 }] },
    ],
  });

const runWrites = (attempt) => attempt.flagWrites.filter((key) => key.endsWith('.gatheringRuns'));

async function gather(overrides = {}) {
  return runRealGatheringAttempt({
    ...awardingFixture(),
    sources: SOURCES,
    versioned: true,
    resolvedCheckResult: resolvedCheck(true, 'Yield'),
    // No blind reservation is held for this run, as for any non-blind start.
    beforeStart: ({ engine }) => {
      engine.blindRunStore.get = () => null;
    },
    ...overrides,
  });
}

const phasesOf = (record) => record.executionJournal.effects.map((effect) => effect.phase);

test('a successful non-blind, non-progressive awarding terminal with no tools or events writes the run 4 times', async () => {
  const attempt = await gather();

  assert.equal(attempt.error, null);
  assert.equal(attempt.record.status, 'succeeded');
  assert.equal(attempt.record.executionJournal.status, 'committed');
  assert.equal(runWrites(attempt).length - attempt.flagWritesAtStart, 4);
  assert.equal(attempt.actor.items.length, 1);
});

test('the matching start writes the run twice', async () => {
  const attempt = await gather();
  assert.equal(attempt.flagWritesAtStart, 2);
});

test('every effect of the journal is recorded applied, including the effects that were no-ops', async () => {
  const attempt = await gather();
  const { effects } = attempt.record.executionJournal;

  assert.deepEqual(
    effects.map((effect) => effect.effectId),
    ['economy', 'results', 'complications', 'tools', 'events', 'reservation', 'presentation']
  );
  assert.ok(phasesOf(attempt.record).every((phase) => phase === 'applied'));
  const receipt = (id) => effects.find((effect) => effect.effectId === id).receipt;
  assert.deepEqual(receipt('complications'), []);
  assert.deepEqual(receipt('tools'), []);
  assert.deepEqual(receipt('events'), { applied: true, eventCount: 0 });
  assert.deepEqual(receipt('reservation'), { released: false });
});

test('a held blind reservation keeps its effect a real write that releases it', async () => {
  const attempt = await gather({
    beforeStart: ({ engine }) => {
      engine.blindRunStore.get = () => true;
    },
  });

  assert.equal(attempt.error, null);
  assert.ok(attempt.stageJournal.some((entry) => entry.stage === 'reservation-released'));
  const reservation = attempt.record.executionJournal.effects.find(
    (effect) => effect.effectId === 'reservation'
  );
  assert.deepEqual(reservation.receipt, { released: true });
  // The real release adds one boundary: its receipt rides with the presentation marker.
  assert.equal(runWrites(attempt).length - attempt.flagWritesAtStart, 5);
});

test('a throwing seam leaves the journal recovery-required with the prefix applied', async () => {
  const attempt = await gather({
    actor: Object.assign(new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] }), {
      async createEmbeddedDocuments() {
        throw new Error('create rejected');
      },
    }),
  });

  assert.equal(attempt.error.code, 'RECOVERY_REQUIRED');
  const { journal } = { journal: attempt.history[0]?.executionJournal };
  assert.equal(journal.status, 'recoveryRequired');
  assert.deepEqual(
    journal.effects.map((effect) => effect.phase),
    ['applied', 'applying', 'planned', 'planned', 'planned', 'planned', 'planned']
  );
});
