/**
 * A d100 attempt its drop rows passed, then failed by an event a trigger forces under
 * `failureWithEvent`, awards its task's Failure set and none of the rows it found: the award is
 * settled after the forced events join, on a versioned run that resolves at once or after a wait.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const ITEMS = ['ore', 'scrap'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id, img: null })])
);
/** Wolves never fire by their own throw, so only the trigger can bring them. */
const WOLVES = { id: 'wolves', name: 'Wolves', dropRate: 0, enabled: true };
const FORCES_WOLVES_ON_60 = {
  id: 'trigger-60',
  condition: { type: 'd100Face', operator: '==', value: 60 },
  outcome: 'none',
  forceEventId: 'wolves',
};

function world(timeRequirement = null) {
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
    timeRequirement,
  });
  fixture.system.gatheringCraftingCheck = {
    enabled: true,
    d100: { failureRule: 'none', checkBreakage: { triggers: [FORCES_WOLVES_ON_60] } },
    failureResultPolicy: 'perRecord',
  };
  fixture.environment.events = [structuredClone(WOLVES)];
  fixture.environment.rules = {
    rewardSelectionMode: 'allDrops',
    eventSelectionMode: 'allDrops',
    eventPolicy: 'failureWithEvent',
    rewardLimit: 99,
    eventLimit: 99,
  };
  return fixture;
}

/** The answered d100 face, as the execution grant carries it. */
const answered = (face) => ({
  success: true,
  outcome: null,
  value: face,
  data: { d100: { roll: face, situationalBonus: 0 } },
  engineEvaluated: true,
});

const awarded = (result) =>
  result.actor.items.map((item) => [item.name, item.system?.quantity ?? null]);

describe('a d100 attempt failed by a trigger-forced event', () => {
  for (const [label, timeRequirement, options] of [
    ['resolving at once', null, {}],
    ['resolving after a wait', { minutes: 1 }, { matureWorldTime: 1000 }],
  ]) {
    it(`awards the Failure set and not the row it found, ${label}`, async () => {
      const result = await runRealGatheringAttempt({
        ...world(timeRequirement),
        sources: SOURCES,
        versioned: true,
        resolvedCheckResult: answered(60),
        rolls: [100],
        ...options,
      });
      assert.equal(result.error, null, JSON.stringify(result.error));
      assert.equal(result.record.status, 'failed');
      assert.deepEqual(
        result.record.checkResult.events.map((event) => event.id),
        ['wolves'],
        'the forced event joined'
      );
      assert.deepEqual(awarded(result), [['scrap', 2]], 'never the ore the row found');
    });
  }
});
