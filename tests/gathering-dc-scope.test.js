/**
 * One DC for every attempt: a Simple or Routed gathering check whose `dcScope` is `system` reads
 * its own DC, adjustment and successes needed for every task, keeps each task's overrides stored,
 * and a timed run keeps the scope it started with. Crafting and Salvage never gain the field.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  gatheringBaseDc,
  gatheringCheckTarget,
  gatheringRequiredCount,
  gatheringTaskOverrides,
  readDcScope,
} from '../src/systems/gatheringCheckTarget.js';
import {
  normalizeCraftingCheck,
  normalizeGatheringCraftingCheck,
  normalizeSalvageCraftingCheck,
} from '../src/systems/normalize/craftingCheck.js';
import { routedOutcomeBand, taskCountRequired } from '../src/systems/runJournalOutcomeBands.js';
import { gatheringOverrideEntries } from '../src/ui/svelte/apps/manager/checks/checkOverrideReadiness.js';
import { buildPreviewCheckArgs } from '../src/ui/svelte/apps/manager/checks/checkPreview.js';
import { planCountConversion } from '../src/ui/svelte/apps/manager/checks/countFormulaConversion.js';

import { countEvaluation } from './helpers/countFixtures.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const OVERRIDES = { dcOverride: 19, adjustmentOverride: 3, successesOverride: 2 };
const SYSTEM = { dc: 12, dcScope: 'system' };

describe('the check’s dcScope', () => {
  it('reads system only when stored as system; absence and anything else read as task', () => {
    assert.equal(readDcScope({ dcScope: 'system' }), 'system');
    for (const check of [{}, null, { dcScope: 'task' }, { dcScope: 'System' }, { dcScope: 1 }]) {
      assert.equal(readDcScope(check), 'task', JSON.stringify(check));
    }
  });

  it('ignores every task override under system and reads each under task', () => {
    assert.deepEqual(gatheringTaskOverrides(SYSTEM, OVERRIDES), {
      dcOverride: null,
      adjustmentOverride: null,
      successesOverride: null,
    });
    assert.deepEqual(gatheringTaskOverrides({ dc: 12 }, OVERRIDES), OVERRIDES);
    assert.equal(gatheringBaseDc(SYSTEM, OVERRIDES), 12);
    assert.equal(gatheringBaseDc({ dc: 12 }, OVERRIDES), 19);
  });

  it('reads the pool’s successes needed and the base adjustment under system', () => {
    const count = { ...SYSTEM, evaluation: countEvaluation({ required: 1 }) };
    assert.equal(gatheringRequiredCount(count, OVERRIDES), 1);
    assert.equal(gatheringCheckTarget(count, OVERRIDES, null).target, 1);
    const attribute = {
      ...SYSTEM,
      evaluation: { target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add' } },
    };
    const actor = { getRollData: () => ({ skill: 14 }) };
    assert.equal(gatheringCheckTarget(attribute, OVERRIDES, actor).target, 14);
    assert.equal(
      gatheringCheckTarget({ ...attribute, dcScope: 'task' }, OVERRIDES, actor).target,
      17
    );
  });

  it('states the Journal’s bands and count from the system’s own numbers', () => {
    const tier = { id: 't', name: 'Yield', success: true, dc: 0 };
    const low = { id: 'l', name: 'Ruined', success: false, dc: -10 };
    const routed = { ...SYSTEM, relativeOutcomes: [tier, low] };
    assert.equal(routedOutcomeBand(tier, routed, OVERRIDES), '≥12');
    assert.equal(routedOutcomeBand(tier, { ...routed, dcScope: 'task' }, OVERRIDES), '≥19');
    const count = { ...routed, evaluation: countEvaluation({ required: 1 }) };
    assert.equal(taskCountRequired(count, OVERRIDES), 1);
  });
});

describe('the stored dcScope', () => {
  it('normalizes onto Routed and Simple only, absent as task', () => {
    const stored = normalizeGatheringCraftingCheck({
      routed: { dcScope: 'system' },
      simple: { dcScope: 'system' },
      progressive: { dcScope: 'system' },
    });
    assert.equal(stored.routed.dcScope, 'system');
    assert.equal(stored.simple.dcScope, 'system');
    assert.ok(!Object.hasOwn(stored.progressive, 'dcScope'), 'Progressive has no DC');
    const absent = normalizeGatheringCraftingCheck({});
    assert.deepEqual([absent.routed.dcScope, absent.simple.dcScope], ['task', 'task']);
    assert.equal(
      normalizeGatheringCraftingCheck({ routed: { dcScope: 'x' } }).routed.dcScope,
      'task'
    );
  });

  it('never reaches a crafting or salvage check', () => {
    const slots = { routed: { dcScope: 'system' }, simple: { dcScope: 'system' } };
    for (const check of [normalizeCraftingCheck(slots), normalizeSalvageCraftingCheck(slots)]) {
      assert.ok(!Object.hasOwn(check.routed, 'dcScope'));
      assert.ok(!Object.hasOwn(check.simple, 'dcScope'));
    }
  });
});

describe('the Checks screen’s readings of a task override', () => {
  const task = {
    id: 'a',
    name: 'Mine',
    resolutionMode: 'routed',
    adjustmentOverride: 0,
    dcOverride: 9,
  };

  it('grades a kept adjustment only where the check reads it', () => {
    assert.equal(gatheringOverrideEntries([task], { dcScope: 'task' })[0].adjustment, 0);
    assert.equal(gatheringOverrideEntries([task], SYSTEM)[0].adjustment, null);
  });

  it('names a DC-only override Convert leaves behind only where the check reads it', () => {
    const check = { rollFormula: '3d6cs>=4', dc: 12 };
    const plan = (scope) =>
      planCountConversion(
        { ...check, dcScope: scope },
        { mode: 'routed', activity: 'gathering', records: { gatheringTasks: [task] } }
      );
    assert.equal(plan('task').overrides, task.name);
    assert.ok(!Object.hasOwn(plan('system'), 'overrides'));
  });

  it('reads a stored dynamic DC as dynamic in crafting alone, as only crafting runs the macro', () => {
    const check = { rollFormula: '3d6cs>=4', dc: 12, dcMode: 'dynamic', thresholdMode: 'exceed' };
    const preview = (activity) =>
      buildPreviewCheckArgs({ activity, mode: 'simple', draft: check }).dynamicDc;
    assert.deepEqual([preview('crafting'), preview('gathering')], [true, false]);
    const convert = (activity) => planCountConversion(check, { mode: 'simple', activity });
    // Crafting refuses to convert a dynamic exceed check; gathering's stored dcMode is inert.
    assert.equal(convert('crafting').convertible, false);
    assert.equal(convert('gathering').convertible, true);
  });
});

const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const COMPONENTS = ['yield', 'ruined'].map((id) => ({
  id,
  name: id,
  registeredItemUuid: uuidOf(id),
}));
const SOURCES = Object.fromEntries(
  COMPONENTS.map(({ id }) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id })])
);
const groups = (success, failure, role = null) => [
  { id: 'g-yield', name: success, results: [{ id: 'r-y', componentId: 'yield', quantity: 1 }] },
  {
    id: 'g-ruined',
    name: failure,
    ...(role && { role }),
    results: [{ id: 'r-r', componentId: 'ruined', quantity: 1 }],
  },
];

/** A Routed or Simple world whose task overrides the DC to 19 above the system's 15. */
function world(mode, dcScope, timeRequirement = null) {
  const fixture = gatheringFixture({
    mode,
    components: COMPONENTS,
    failureResultPolicy: 'always',
    timeRequirement,
    resultGroups:
      mode === 'routed' ? groups('Yield', 'Ruined') : groups('Success', 'Failure', 'failure'),
  });
  const check = fixture.system.gatheringCraftingCheck;
  if (mode === 'simple') {
    check.simple = { rollFormula: '1d20', dc: 15 };
    fixture.task.checkEnabled = true;
  }
  if (dcScope) check[mode].dcScope = dcScope;
  fixture.task.dcOverride = 19;
  return fixture;
}

async function attempt(fixture, options = {}) {
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources: SOURCES,
    rollTotal: 16,
    ...options,
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  return result;
}

describe('an attempt under one DC for every attempt', () => {
  for (const mode of ['routed', 'simple']) {
    it(`${mode}: rolls against the system DC and keeps the task’s override stored`, async () => {
      const fixture = world(mode, 'system');
      const result = await attempt(fixture);
      assert.equal(result.record.status, 'succeeded');
      assert.equal(result.record.checkResult.data.dc, 15);
      assert.equal(fixture.task.dcOverride, 19);
      const task = await attempt(world(mode, 'task'));
      assert.equal(task.record.status, 'failed');
      assert.equal(task.record.checkResult.data.dc, 19);
    });

    it(`${mode}: rolls against the slot's own DC under either scope with no override`, async () => {
      for (const dcScope of ['task', 'system']) {
        const fixture = world(mode, dcScope);
        fixture.task.dcOverride = null;
        // A slot DC apart from the literal 15 a missing one falls back to.
        fixture.system.gatheringCraftingCheck[mode].dc = 13;
        const result = await attempt(fixture);
        assert.equal(result.record.checkResult.data.dc, 13, dcScope);
      }
    });

    it(`${mode}: reads no stored dynamic DC, rolling against the static one`, async () => {
      for (const dcScope of ['task', 'system']) {
        const fixture = world(mode, dcScope);
        fixture.task.dcOverride = null;
        // A slot DC apart from the literal 15 a missing one falls back to.
        fixture.system.gatheringCraftingCheck[mode].dc = 13;
        Object.assign(fixture.system.gatheringCraftingCheck[mode], {
          dcMode: 'dynamic',
          macroUuid: 'Macro.never-run',
        });
        const result = await attempt(fixture);
        assert.equal(result.record.status, 'succeeded', dcScope);
        assert.equal(result.record.checkResult.data.dc, 13, dcScope);
      }
    });
  }

  it('keeps the scope a timed run started with, whichever way it changes', async () => {
    for (const mode of ['routed', 'simple']) {
      for (const [start, after, status] of [
        ['task', 'system', 'failed'],
        ['system', 'task', 'succeeded'],
      ]) {
        const fixture = world(mode, start, { minutes: 1 });
        const result = await attempt(fixture, {
          worldTime: 100,
          matureWorldTime: 200,
          beforeMature: () => {
            fixture.system.gatheringCraftingCheck[mode].dcScope = after;
          },
        });
        assert.equal(result.record.status, status, `${mode}: ${start} then ${after}`);
      }
    }
  });
});
