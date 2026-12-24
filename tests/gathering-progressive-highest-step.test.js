/**
 * Progressive gathering's "highest step only": the steps the value covers still spend it, only the
 * last of them is granted, the others are reported as met and fire no stage complication, and a
 * timed run keeps the award rule it started with.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { authoredComplication } from './helpers/complicationFixtures.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const COSTS = { ore: 2, coal: 3, copper: 3, ingot: 5 };
const SOURCES = Object.fromEntries(
  Object.keys(COSTS).map((id) => [
    uuidOf(id),
    compendiumSourceItem({ uuid: uuidOf(id), name: id, img: `icons/${id}.webp` }),
  ])
);
const component = (id, difficulty) => ({
  id,
  name: id,
  registeredItemUuid: uuidOf(id),
  difficulty,
  complications: ['stageAwarded', 'stageMissed'].map((clause) =>
    authoredComplication({
      id: `${id}-${clause}`,
      when: { [clause]: true },
      activity: 'gathering',
      effectRoll: { enabled: false, expr: '', label: '' },
      macroUuid: null,
    })
  ),
});

function world(progressive, timed = false) {
  const fixture = gatheringFixture({
    mode: 'progressive',
    components: Object.entries(COSTS).map(([id, cost]) => component(id, cost)),
    timeRequirement: timed ? { minutes: 1 } : null,
    resultGroups: [
      {
        id: 'group-steps',
        name: 'Steps',
        results: Object.keys(COSTS).map((id) => ({
          id: `step-${id}`,
          componentId: id,
          quantity: 1,
        })),
      },
    ],
  });
  fixture.system.gatheringCraftingCheck.progressive = { rollFormula: '1d20', ...progressive };
  return fixture;
}

const rolled = (value) => ({
  success: true,
  status: 'success',
  outcome: null,
  value,
  data: { total: value, formula: '1d20' },
});

async function attempt(progressive, value, options = {}) {
  const result = await runRealGatheringAttempt({
    ...world(progressive, options.matureWorldTime != null),
    sources: SOURCES,
    versioned: true,
    resolvedCheckResult: rolled(value),
    ...options,
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  const fired = result.maturedResult?.complications ?? result.response?.complications ?? [];
  return {
    items: result.actor.items.map((item) => item.name),
    meta: result.record.checkResult.resolutionMeta,
    fired: fired.map((entry) => [entry.resultId, entry.buckets[0], entry.complicationId]),
  };
}

test('highest step only grants the last covered step and reports the cheaper ones as met', async () => {
  const outcome = await attempt({ awardMode: 'equal', awardStages: 'highest' }, 8);

  assert.deepEqual(outcome.items, ['copper']);
  assert.deepEqual(outcome.meta, {
    awardedResultIds: ['step-copper'],
    remaining: 0,
    partialResultId: null,
    haltedResultId: 'step-ingot',
    skippedResultIds: [],
    metResultIds: ['step-ore', 'step-coal'],
  });
  // A met step fires neither its awarded nor its missed complication.
  assert.deepEqual(outcome.fired, [
    ['step-copper', 'full', 'copper-stageAwarded'],
    ['step-ingot', 'halted', 'ingot-stageMissed'],
  ]);
});

test('highest step only follows the comparison, and grants the one step a value covers', async () => {
  const beaten = await attempt({ awardMode: 'exceed', awardStages: 'highest' }, 8);
  assert.deepEqual(beaten.items, ['coal']);
  assert.deepEqual(beaten.meta.metResultIds, ['step-ore']);

  const single = await attempt({ awardMode: 'equal', awardStages: 'highest' }, 2);
  assert.deepEqual(single.items, ['ore']);
  assert.equal('metResultIds' in single.meta, false);

  const none = await attempt({ awardMode: 'equal', awardStages: 'highest' }, 1);
  assert.deepEqual(none.items, []);
  assert.equal('metResultIds' in none.meta, false);
});

test('Partial with highest stored awards every step, as Partial alone does', async () => {
  const stored = await attempt({ awardMode: 'partial', awardStages: 'highest' }, 6);
  const plain = await attempt({ awardMode: 'partial' }, 6);
  assert.deepEqual(stored, plain);
  assert.deepEqual(stored.items, ['ore', 'coal', 'copper']);
});

test('a timed run keeps the award rule it started with', async () => {
  const timed = (progressive, edit) =>
    attempt(progressive, 8, {
      worldTime: 100,
      matureWorldTime: 300,
      beforeMature: ({ engine }) => edit(engine.getSystems()[0].gatheringCraftingCheck.progressive),
    });

  const startedAll = await timed({ awardMode: 'equal' }, (live) => {
    live.awardStages = 'highest';
  });
  assert.deepEqual(startedAll.items, ['ore', 'coal', 'copper']);

  const startedHighest = await timed({ awardMode: 'equal', awardStages: 'highest' }, (live) => {
    live.awardStages = 'all';
  });
  assert.deepEqual(startedHighest.items, ['copper']);
});
