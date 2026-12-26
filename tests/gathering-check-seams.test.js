import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  gatheringBaseDc,
  gatheringCheckTarget,
  gatheringRequiredCount,
} from '../src/systems/gatheringCheckTarget.js';
import { anyFindChance, settleD100Attempt } from '../src/systems/gatheringD100Settle.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import {
  normalizeCraftingCheck,
  normalizeGatheringCraftingCheck,
  normalizeSalvageCraftingCheck,
} from '../src/systems/normalize/craftingCheck.js';
import { normalizeGatheringSlots } from '../src/systems/normalize/gatheringCheckSlots.js';

import { gatheringFixture } from './helpers/real-gathering-attempt.js';

const COUNT_CHECK = {
  dc: 12,
  evaluation: { product: 'count', pool: { formula: '3d6', threshold: '4', required: 2 } },
};

describe('gathering check target', () => {
  it('reads a finite task dcOverride, truncated, before the check DC', () => {
    assert.equal(gatheringBaseDc({ dc: 12 }, { dcOverride: 18.7 }), 18);
    assert.equal(gatheringBaseDc({ dc: 12 }, { dcOverride: null }), 12);
    assert.equal(gatheringBaseDc({ dc: 12 }, { dcOverride: '20' }), 12);
  });

  it('falls back to DC 15 when the check has no DC or a non-numeric one', () => {
    assert.equal(gatheringBaseDc({}, {}), 15);
    assert.equal(gatheringBaseDc(null, null), 15);
    assert.equal(gatheringBaseDc({ dc: 'abc' }, {}), 15);
    assert.equal(gatheringBaseDc({ dc: 9.9 }, {}), 9);
  });

  it("reads a count check's integer successesOverride, 0 included, else the pool's", () => {
    assert.equal(gatheringRequiredCount(COUNT_CHECK, { successesOverride: 0 }), 0);
    assert.equal(gatheringRequiredCount(COUNT_CHECK, { successesOverride: 4 }), 4);
    assert.equal(gatheringRequiredCount(COUNT_CHECK, {}), 2);
  });

  it('resolves a fixed target from the base DC and a count target from the required count', () => {
    const fixed = gatheringCheckTarget({ dc: 12 }, { dcOverride: 18 }, null);
    assert.deepEqual([fixed.ok, fixed.target, fixed.source], [true, 18, 'fixed']);
    const count = gatheringCheckTarget(COUNT_CHECK, { successesOverride: 3, dcOverride: 99 }, null);
    assert.deepEqual([count.ok, count.target, count.source], [true, 3, 'count']);
  });
});

describe("a versioned run's check target", () => {
  const engine = new GatheringEngine({ localize: (key) => key });
  const { system, environment, task } = gatheringFixture({ mode: 'routed' });
  const policyFor = (taskFields, routed = system.gatheringCraftingCheck.routed) =>
    engine._versionedCheckDescriptor({
      actor: { uuid: 'Actor.g', system: {} },
      run: { taskId: task.id },
      system: { ...system, gatheringCraftingCheck: { ...system.gatheringCraftingCheck, routed } },
      environment,
      task: { ...task, resolutionMode: 'routed', ...taskFields },
    }).privateEvaluation.decisionPolicy;

  it("reads the task's DC override", () => {
    assert.deepEqual([policyFor({ dcOverride: 18 }).dc, policyFor({}).dc], [18, 15]);
  });

  it("reads the task's required-count override", () => {
    const count = { ...system.gatheringCraftingCheck.routed, evaluation: COUNT_CHECK.evaluation };
    assert.equal(policyFor({ successesOverride: 3 }, count).count.required, 3);
  });
});

describe('d100 settling', () => {
  const rows = [
    { id: 'a', rank: 0, dropped: true, finalDropRate: 60 },
    { id: 'b', rank: 1, dropped: false, finalDropRate: 90 },
    { id: 'c', rank: 2, dropped: true, finalDropRate: 10 },
  ];
  const settle = (rules) => settleD100Attempt({ roll: 42, itemRows: rows, rules });

  it('keeps the roll and every evaluated row', () => {
    const settled = settle({ rewardSelectionMode: 'allDrops' });
    assert.equal(settled.roll, 42);
    assert.equal(settled.itemRows, rows);
  });

  it('selects only dropped rows under the reward mode and limit', () => {
    const ids = (rules) => settle(rules).selectedItems.map((row) => row.id);
    assert.deepEqual(ids({ rewardSelectionMode: 'allDrops' }), ['a', 'c']);
    assert.deepEqual(ids({ rewardSelectionMode: 'highestRankedDrop' }), ['a']);
    assert.deepEqual(ids({ rewardSelectionMode: 'rarestDrop' }), ['c']);
    assert.deepEqual(ids({ rewardSelectionMode: 'limitedDrops', rewardLimit: 1 }), ['a']);
    assert.deepEqual(ids({ rewardSelectionMode: 'limitedDrops', rewardLimit: 5 }), ['a', 'c']);
  });

  it('answers the at-least-one-find chance of one shared roll: the chance of its likeliest row', () => {
    assert.equal(anyFindChance([]), 0);
    assert.equal(anyFindChance([0.25]), 0.25);
    assert.equal(anyFindChance([0.2, 0.5, 0.5]), 0.5);
    assert.equal(anyFindChance([1.5, NaN]), 1);
    assert.equal(anyFindChance([-0.5]), 0);
  });
});

describe('gathering check slots', () => {
  it('normalizes each slot with the normalizer passed for it', () => {
    const slots = normalizeGatheringSlots(
      { progressive: 'p', routed: 'r', simple: 's', d100: 'd' },
      {
        progressive: (value) => ({ formula: `P:${value}` }),
        routed: (value) => ({ formula: `R:${value}` }),
        simple: (value) => ({ formula: `S:${value}` }),
        triggers: { normalizeTrigger: () => null, legacyTriggers: () => [] },
      }
    );
    const none = { triggers: [] };
    assert.deepEqual(slots, {
      progressive: { formula: 'P:p', checkBreakage: none, awardStages: 'all' },
      routed: { formula: 'R:r', checkBreakage: none, dcScope: 'task' },
      simple: { formula: 'S:s', checkBreakage: none, dcScope: 'task' },
    });
  });

  it('keeps highest step only, except under Partial, and reads anything else as all', () => {
    const stages = (progressive) => normalizeGatheringCraftingCheck({ progressive }).progressive;
    assert.equal(stages({ awardStages: 'highest' }).awardStages, 'highest');
    assert.equal(stages({ awardMode: 'exceed', awardStages: 'highest' }).awardStages, 'highest');
    assert.equal(stages({ awardMode: 'partial', awardStages: 'highest' }).awardStages, 'all');
    assert.equal(stages({ awardStages: 'lowest' }).awardStages, 'all');
    assert.equal(stages(undefined).awardStages, 'all');
  });

  it('gives Crafting and Salvage no award stages, so their previews grant every step', () => {
    const typed = { progressive: { awardMode: 'equal', awardStages: 'highest' } };
    for (const normalize of [normalizeCraftingCheck, normalizeSalvageCraftingCheck]) {
      const { progressive } = normalize(typed);
      assert.equal(progressive.awardMode, 'equal', normalize.name);
      assert.equal(Object.hasOwn(progressive, 'awardStages'), false, normalize.name);
    }
  });

  it('keeps the stored key order of the gathering check, Simple after the older slots', () => {
    assert.deepEqual(Object.keys(normalizeGatheringCraftingCheck({})).slice(0, 5), [
      'enabled',
      'failureResultPolicy',
      'progressive',
      'routed',
      'simple',
    ]);
  });
});
