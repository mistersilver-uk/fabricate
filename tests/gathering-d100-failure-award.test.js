/**
 * A failed d100 attempt awards its task's Failure set through the real engine: under the failure
 * result policy the attempt started with, whatever failed it, never beside a drop row an
 * event-failed attempt found, and never once a Tool's break voids the attempt.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settleD100FailureAward } from '../src/systems/gatheringD100FailureAward.js';

import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const ITEMS = ['herb', 'ore', 'scrap'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id, img: null })])
);
const COMPONENTS = ITEMS.map((id) => ({ id, name: id, img: null, registeredItemUuid: uuidOf(id) }));
/** Ore drops on every face; herb on 51 and up. */
const DROP_ROWS = [
  { id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 100, enabled: true },
  { id: 'row-herb', componentId: 'herb', quantity: 1, dropRate: 50, enabled: true },
];
const FAILURE_SET = {
  id: 'set-failure',
  name: 'Scraps',
  role: 'failure',
  results: [{ id: 'r-scrap', componentId: 'scrap', quantity: 2 }],
};
const WOLVES = { id: 'wolves', name: 'Wolves', dropRate: 100, enabled: true };
const FAILS_ON_42 = {
  id: 'trigger-42',
  condition: { type: 'd100Face', operator: '==', value: 42 },
  outcome: 'failure',
  breakTools: false,
};

/** A d100 world failing on a natural 1, holding a Failure set unless `failureSet` is false. */
function world({
  policy = 'perRecord',
  d100 = { failureRule: 'natural1' },
  eventPolicy = 'successWithEvent',
  failureSet = true,
  timeRequirement = null,
} = {}) {
  const fixture = gatheringFixture({
    components: COMPONENTS,
    dropRows: structuredClone(DROP_ROWS),
    resultGroups: failureSet ? [structuredClone(FAILURE_SET)] : [],
    timeRequirement,
  });
  fixture.system.gatheringCraftingCheck = { enabled: true, d100, failureResultPolicy: policy };
  fixture.environment.events = [structuredClone(WOLVES)];
  fixture.environment.rules = {
    rewardSelectionMode: 'allDrops',
    eventSelectionMode: 'allDrops',
    eventPolicy,
    rewardLimit: 99,
    eventLimit: 99,
  };
  return fixture;
}

/** One attempt whose shared d100 shows `face`; the event's throw shows `eventFace`. */
async function attemptAt(fixture, face, { eventFace = 100, ...options } = {}) {
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources: SOURCES,
    rolls: [face, eventFace],
    ...options,
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  return result;
}

/** Each created item as `[name, quantity]`, sorted. */
const awarded = (result) =>
  result.actor.items
    .map((item) => [item.name, item.system?.quantity ?? null])
    .sort(([a], [b]) => a.localeCompare(b));

describe('a failed d100 attempt and its Failure set', () => {
  it('awards the Failure set, and the record names exactly what the character received', async () => {
    const result = await attemptAt(world(), 1);
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(awarded(result), [['scrap', 2]]);
    assert.deepEqual(
      result.record.createdResults.map((entry) => [entry.componentId, entry.quantity]),
      [['scrap', 2]],
      'the record and the actor agree'
    );
  });

  it('awards nothing while the failure result policy is never', async () => {
    const result = await attemptAt(world({ policy: 'never' }), 1);
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(awarded(result), []);
    assert.deepEqual(result.record.createdResults, []);
  });

  it('awards the drops, and not the Failure set, on a success', async () => {
    const result = await attemptAt(world(), 60);
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(awarded(result), [
      ['herb', 1],
      ['ore', 1],
    ]);
  });

  it('awards the Failure set in place of the rows an event-failed attempt found', async () => {
    const result = await attemptAt(world({ eventPolicy: 'failureWithEvent' }), 60, {
      eventFace: 1,
    });
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(
      result.record.checkResult.events.map((event) => event.id),
      ['wolves']
    );
    assert.deepEqual(awarded(result), [['scrap', 2]], 'no found row is awarded');
  });

  it('awards the Failure set when a trigger fails the attempt', async () => {
    const result = await attemptAt(
      world({ d100: { failureRule: 'none', checkBreakage: { triggers: [FAILS_ON_42] } } }),
      42
    );
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(awarded(result), [['scrap', 2]]);
  });

  it('awards it on the versioned path an answered roll takes', async () => {
    const resolvedCheckResult = {
      success: true,
      outcome: null,
      value: 1,
      data: { d100: { roll: 1, situationalBonus: 0 } },
      engineEvaluated: true,
    };
    const result = await attemptAt(world(), 1, {
      versioned: true,
      resolvedCheckResult,
      rolls: [100],
    });
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(awarded(result), [['scrap', 2]]);
  });

  it('settles a timed run under the policy it started with, either way', async () => {
    for (const [atStart, atMaturity, expected] of [
      ['perRecord', 'never', [['scrap', 2]]],
      ['never', 'perRecord', []],
    ]) {
      const fixture = world({ policy: atStart, timeRequirement: { minutes: 1 } });
      const result = await attemptAt(fixture, 1, {
        matureWorldTime: 1000,
        beforeMature: () => {
          fixture.system.gatheringCraftingCheck.failureResultPolicy = atMaturity;
        },
      });
      assert.equal(result.record.status, 'failed');
      assert.deepEqual(awarded(result), expected, `${atStart} at the start`);
    }
  });

  it('awards nothing once a Tool breaking fails the attempt, though it had failed already', async () => {
    const fixture = world();
    fixture.environment.rules.toolBreakagePolicy = 'failureOnBreak';
    fixture.task.toolIds = ['tool-pick'];
    Object.defineProperty(fixture.environment, '__libraryTools', {
      value: new Map([['tool-pick', { id: 'tool-pick', componentId: 'ore', enabled: true }]]),
      enumerable: false,
    });
    const toolBreakage = {
      plan: async ({ tools }) => tools.map((tool) => ({ toolId: tool.id, broken: true })),
      apply: async () => [],
    };
    const result = await attemptAt(fixture, 1, { toolBreakage });
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(awarded(result), []);
  });
});

describe('settling the award', () => {
  const d100Task = { resolutionMode: 'd100', resultGroups: [FAILURE_SET] };
  const found = [{ id: 'drops', results: [{ id: 'row-ore', componentId: 'ore', quantity: 1 }] }];

  it('replaces the found rows and marks the award only while the task has a Failure set', () => {
    const failed = { status: 'failed', resultGroups: found };
    const settled = settleD100FailureAward({ task: d100Task, outcome: failed });
    assert.deepEqual(
      settled.resultGroups.map((group) => group.id),
      ['set-failure']
    );
    assert.equal(settled.resultGroups[0].results[0].resultRowId, 'set-failure:r-scrap:0');
    assert.equal(settled.failureAward, true);
    const bare = settleD100FailureAward({
      task: { resolutionMode: 'd100', resultGroups: [] },
      outcome: failed,
    });
    assert.deepEqual(bare.resultGroups, []);
    assert.equal(bare.failureAward, false);
  });

  it('leaves a success, and every other mode, as it is', () => {
    const succeeded = { status: 'succeeded', resultGroups: found };
    assert.equal(settleD100FailureAward({ task: d100Task, outcome: succeeded }), succeeded);
    const routed = { status: 'failed', resultGroups: found };
    const task = { ...d100Task, resolutionMode: 'routed' };
    assert.equal(settleD100FailureAward({ task, outcome: routed }), routed);
  });
});
