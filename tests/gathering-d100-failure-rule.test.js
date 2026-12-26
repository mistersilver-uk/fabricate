/**
 * The d100 failure rule through the real engine: which raw faces fail an attempt outright, what a
 * failed attempt records and awards, that its events still roll, how a timed run reads the rule it
 * started under, what the Journal says, and how the listed chances are capped. The rule's absence
 * is pinned face by face by `gathering-d100-golden.test.js`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { d100Rule, normalizeD100Rule } from '../src/systems/gatheringD100Rule.js';
import { gatheringLiveYield } from '../src/ui/presenters/gatheringRunYield.js';
import { presentHistory } from '../src/ui/svelte/apps/journal/historyPresentation.js';

import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const ITEMS = ['herb', 'ore'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id, img: null })])
);
const COMPONENTS = ITEMS.map((id) => ({
  id,
  name: id,
  img: null,
  registeredItemUuid: uuidOf(id),
  difficulty: 1,
}));
/** Ore drops on every face; herb on 51 and up. */
const DROP_ROWS = [
  { id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 100, enabled: true },
  { id: 'row-herb', componentId: 'herb', quantity: 1, dropRate: 50, enabled: true },
];
const WOLVES = { id: 'wolves', name: 'Wolves', dropRate: 100, enabled: true };

/** A d100 world whose gathering check stores `d100` as its rule block. */
function world({ d100, timeRequirement = null, selectionMode = 'targeted' } = {}) {
  const fixture = gatheringFixture({
    components: COMPONENTS,
    dropRows: structuredClone(DROP_ROWS),
    timeRequirement,
    selectionMode,
  });
  fixture.system.gatheringCraftingCheck = { enabled: true, ...(d100 && { d100 }) };
  fixture.environment.events = [structuredClone(WOLVES)];
  fixture.environment.rules = {
    rewardSelectionMode: 'allDrops',
    eventSelectionMode: 'allDrops',
    eventPolicy: 'successWithEvent',
    rewardLimit: 99,
    eventLimit: 99,
  };
  return fixture;
}

/** One attempt whose shared d100 shows `face`; every event's throw shows 100. */
async function attemptAt(fixture, face, options = {}) {
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources: SOURCES,
    rolls: [face, 100],
    ...options,
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  return result;
}

const awarded = (result) =>
  result.actor.items.map((item) => item.name).sort((a, b) => a.localeCompare(b));
const failedBy = (result) => result.record?.checkResult?.failedBy ?? null;

describe('the stored failure rule', () => {
  it('keeps a bar from 2 to 99 and reads anything else as the default of 5', () => {
    const cases = [
      [1, 5],
      [2, 2],
      [99, 99],
      [100, 5],
      [2.5, 5],
      ['12', 12],
      ['twelve', 5],
      ['', 5],
      [NaN, 5],
      [null, 5],
    ];
    for (const [stored, read] of cases) {
      const rule = normalizeD100Rule({ failureRule: 'threshold', failureBelow: stored });
      assert.equal(rule.failureBelow, read, `failureBelow ${String(stored)}`);
    }
  });

  it('reads an absent or unknown rule as none, which fails no face', () => {
    for (const source of [undefined, null, {}, { failureRule: 'sometimes' }]) {
      assert.equal(normalizeD100Rule(source).failureRule, 'none');
      assert.equal(d100Rule.failingFaces({ gatheringCraftingCheck: { d100: source } }), 0);
    }
  });

  it('fails the faces below the bar: one for a natural 1, bar minus one for a threshold', () => {
    const faces = (d100) => d100Rule.failingFaces({ gatheringCraftingCheck: { d100 } });
    assert.equal(faces({ failureRule: 'natural1', failureBelow: 40 }), 1);
    assert.equal(faces({ failureRule: 'threshold', failureBelow: 2 }), 1);
    assert.equal(faces({ failureRule: 'threshold', failureBelow: 99 }), 98);
    assert.equal(faces({ failureRule: 'none', failureBelow: 40 }), 0);
  });
});

describe('a d100 attempt under the failure rule', () => {
  it('fails at the bar minus one and not at the bar, at both ends of the range', async () => {
    for (const [below, failing, passing] of [
      [2, 1, 2],
      [99, 98, 99],
    ]) {
      const fixture = world({ d100: { failureRule: 'threshold', failureBelow: below } });
      const failed = await attemptAt(fixture, failing);
      assert.equal(failed.record.status, 'failed', `${failing} fails below ${below}`);
      assert.deepEqual(failedBy(failed), { rule: 'threshold', below, face: failing });
      const passed = await attemptAt(
        world({ d100: fixture.system.gatheringCraftingCheck.d100 }),
        passing
      );
      assert.equal(passed.record.status, 'succeeded', `${passing} passes below ${below}`);
      assert.equal(failedBy(passed), null);
      assert.deepEqual(awarded(passed), passing > 50 ? ['herb', 'ore'] : ['ore']);
    }
  });

  it('awards nothing, marks every row not dropped and still rolls its events', async () => {
    const result = await attemptAt(world({ d100: { failureRule: 'natural1' } }), 1);
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(awarded(result), []);
    assert.deepEqual(result.record.createdResults, []);
    assert.deepEqual(
      result.record.checkResult.itemRows.map((row) => [row.id, row.dropped]),
      [
        ['row-ore', false],
        ['row-herb', false],
      ]
    );
    assert.deepEqual(result.record.checkResult.items, []);
    assert.equal(result.record.checkResult.roll, 1, 'the face is kept');
    assert.deepEqual(
      result.record.checkResult.events.map((event) => event.id),
      ['wolves'],
      'the event still rolls'
    );
  });

  it('settles a natural 1 exactly as a threshold of 2, face by face', async () => {
    for (const face of [1, 2, 3, 51, 100]) {
      const natural = await attemptAt(world({ d100: { failureRule: 'natural1' } }), face);
      const below2 = await attemptAt(
        world({ d100: { failureRule: 'threshold', failureBelow: 2 } }),
        face
      );
      assert.equal(natural.record.status, below2.record.status, `face ${face}`);
      assert.deepEqual(awarded(natural), awarded(below2), `face ${face}`);
      assert.equal(failedBy(natural)?.below, failedBy(below2)?.below, `face ${face}`);
    }
  });

  it('reads the raw face, so no situational bonus rescues a failing one', async () => {
    const fixture = world({ d100: { failureRule: 'threshold', failureBelow: 10 } });
    // A bonus of 60 lifts 9 to 69, which drops both rows were the rule to read it.
    const resolvedCheckResult = {
      success: true,
      outcome: null,
      value: 9,
      data: { d100: { roll: 9, situationalBonus: 60 } },
      engineEvaluated: true,
    };
    const result = await attemptAt(fixture, 9, {
      versioned: true,
      resolvedCheckResult,
      rolls: [100],
    });
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(failedBy(result), { rule: 'threshold', below: 10, face: 9 });
    assert.deepEqual(awarded(result), []);
  });

  it('still breaks a Tool that breaks on its own, and hands it no check breakage', async () => {
    const fixture = world({ d100: { failureRule: 'natural1' } });
    fixture.task.toolIds = ['tool-pick'];
    Object.defineProperty(fixture.environment, '__libraryTools', {
      value: new Map([['tool-pick', { id: 'tool-pick', componentId: 'ore', enabled: true }]]),
      enumerable: false,
    });
    const calls = [];
    const toolBreakage = {
      plan: async ({ tools, checkBreakage }) => {
        calls.push(['plan', checkBreakage]);
        return tools.map((tool) => ({ toolId: tool.id, broken: true }));
      },
      apply: async ({ tools }) => {
        calls.push(['apply', tools.map((tool) => tool.id)]);
        return [];
      },
    };
    const result = await attemptAt(fixture, 1, { toolBreakage });
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(calls[0], ['plan', null], 'd100 has no check slot to break Tools through');
    assert.ok(
      calls.some(([kind, ids]) => kind === 'apply' && ids.includes('tool-pick')),
      "the Tool's own breakage is applied"
    );
  });

  it('settles a timed run by the rule it started under', async () => {
    const fixture = world({
      d100: { failureRule: 'natural1' },
      timeRequirement: { minutes: 1 },
    });
    const result = await attemptAt(fixture, 1, {
      matureWorldTime: 1000,
      beforeMature: () => {
        fixture.system.gatheringCraftingCheck.d100 = { failureRule: 'none' };
      },
    });
    assert.equal(result.record.status, 'failed', 'the start snapshot keeps natural 1');
    assert.equal(failedBy(result)?.rule, 'natural1');
  });

  it('fails a blind run without telling its player why', async () => {
    const fixture = world({ d100: { failureRule: 'natural1' }, selectionMode: 'blind' });
    const result = await attemptAt({ ...fixture, taskId: null }, 1);
    assert.equal(result.record.status, 'failed');
    assert.equal(failedBy(result), null, 'the record keeps no rule to tell');
    const entry = result.project();
    assert.equal(entry.gatheringYield ?? null, null, 'no yield, so no failure rule, is shown');
    const { failureDetail } = presentHistory(entry, (key) => key);
    assert.equal(failureDetail, 'FABRICATE.App.Journal.History.FailureReason');
  });
});

// A d100 check trigger that fails the attempt on the face 42; its id never reaches the Journal.
const FAILS_ON_42 = {
  id: 'trigger-secret',
  condition: { type: 'd100Face', operator: '==', value: 42 },
  outcome: 'failure',
  breakTools: false,
};

describe('what the Journal and the listing say about the rule', () => {
  const localize = (key, data) => (data ? `${key} ${JSON.stringify(data)}` : key);

  it('names the rule and the face that failed the attempt', async () => {
    for (const [d100, face, key] of [
      [{ failureRule: 'natural1' }, 1, 'D100FailedNatural1'],
      [{ failureRule: 'threshold', failureBelow: 20 }, 7, 'D100FailedBelow'],
      [{ checkBreakage: { triggers: [FAILS_ON_42] } }, 42, 'D100FailedTrigger'],
    ]) {
      const result = await attemptAt(world({ d100 }), face);
      const { failureDetail } = presentHistory(result.project(), localize);
      assert.ok(failureDetail.startsWith(`FABRICATE.App.Journal.History.${key}`), failureDetail);
      assert.ok(failureDetail.includes(`"face":${face}`), failureDetail);
      assert.ok(!failureDetail.includes(FAILS_ON_42.id), 'no trigger is named');
    }
    const unruled = await attemptAt(world({}), 1);
    assert.equal(unruled.project().gatheringYield.failedBy, undefined);
  });

  it('caps a listed chance at the faces the rule lets through', async () => {
    const fixture = world({ d100: { failureRule: 'threshold', failureBelow: 11 } });
    const result = await runRealGatheringAttempt({
      ...fixture,
      sources: SOURCES,
      richStateMethods: ['previewDropBreakdown', 'taskSuccessChance', 'composeEnvironment'],
    });
    const rich = result.engine.richState;
    const environment = rich.composeEnvironment(fixture.environment, fixture.system);
    const preview = await rich.previewDropBreakdown({
      environment,
      task: fixture.task,
      actor: result.actor,
      system: fixture.system,
    });
    assert.deepEqual(
      preview.drops.map((drop) => [drop.id, drop.finalChance, drop.threshold]),
      [
        ['row-ore', 0.9, 1],
        ['row-herb', 0.5, 51],
      ]
    );
    assert.equal(rich.taskSuccessChance(fixture.task, environment, fixture.system), 0.9);

    // A live run's Journal preview reads the rule from the system it was handed.
    const live = gatheringLiveYield({
      run: { craftingSystemId: fixture.system.id },
      system: fixture.system,
      context: { task: fixture.task },
      readers: {
        actualRoll: () => null,
        rowEntry: (row, _systemId, _index, chance) => ({ id: row.id, chance }),
      },
    });
    assert.deepEqual(
      live.entries.map((entry) => [entry.id, entry.chance, entry.threshold]),
      [
        ['row-ore', 90, 1],
        ['row-herb', 50, 51],
      ]
    );
  });
});
