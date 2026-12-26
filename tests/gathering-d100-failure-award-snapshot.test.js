/**
 * A timed d100 run awards the Failure set its task held at the start: an edit to the set while the
 * run waits reaches the next attempt, never this one, on a legacy and on a versioned run.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const ITEMS = ['ore', 'scrap', 'bone'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id, img: null })])
);

function world() {
  const fixture = gatheringFixture({
    components: ITEMS.map((id) => ({ id, name: id, img: null, registeredItemUuid: uuidOf(id) })),
    dropRows: [{ id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 100, enabled: true }],
    resultGroups: [
      {
        id: 'set-failure',
        name: 'Scraps',
        role: 'failure',
        results: [{ id: 'r-scrap', componentId: 'scrap', quantity: 2 }],
      },
    ],
    timeRequirement: { minutes: 1 },
  });
  fixture.system.gatheringCraftingCheck = {
    enabled: true,
    d100: { failureRule: 'natural1' },
    failureResultPolicy: 'perRecord',
  };
  return fixture;
}

/** The answered natural 1 a versioned run's execution grant carries. */
const NATURAL_1 = {
  success: true,
  outcome: null,
  value: 1,
  data: { d100: { roll: 1, situationalBonus: 0 } },
  engineEvaluated: true,
};

describe('a Failure set edited while a d100 run waits', () => {
  for (const versioned of [false, true]) {
    it(`awards the set as it was at the start, ${versioned ? 'versioned' : 'legacy'}`, async () => {
      const result = await runRealGatheringAttempt({
        ...world(),
        sources: SOURCES,
        rolls: [1],
        versioned,
        ...(versioned && { resolvedCheckResult: NATURAL_1 }),
        matureWorldTime: 1000,
        beforeMature: ({ task }) => {
          task.resultGroups[0].results = [{ id: 'r-bone', componentId: 'bone', quantity: 3 }];
        },
      });
      assert.equal(result.error, null, JSON.stringify(result.error));
      assert.equal(result.record.status, 'failed');
      assert.deepEqual(
        result.actor.items.map((item) => [item.name, item.system?.quantity ?? null]),
        [['scrap', 2]]
      );
    });
  }
});
