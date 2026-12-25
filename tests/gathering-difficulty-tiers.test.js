/**
 * Named difficulty tiers on the gathering check: a Simple or Routed task that names one of its
 * check's tiers (`checkTierId`) reads that tier's DC, adjustment and successes needed wherever its
 * own override is unset; a deleted tier reads as the system's; one DC for every attempt reads
 * neither; and a timed run keeps the tier it started with.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  gatheringBaseDc,
  gatheringCheckTarget,
  gatheringRequiredCount,
  gatheringTargetBasis,
  gatheringTaskDifficulty,
  gatheringTaskTier,
  gatheringTaskTierMissing,
} from '../src/systems/gatheringCheckTarget.js';
import {
  normalizeLibraryTask,
  normalizeStoreTask,
  projectRuntimeTask,
} from '../src/systems/gatheringTaskNormalizer.js';
import { routedOutcomeBand, taskCountRequired } from '../src/systems/runJournalOutcomeBands.js';

import { countEvaluation } from './helpers/countFixtures.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const HARD = { id: 'tier-hard', name: 'Hard', dc: 19, adjustment: 3, successes: 2 };
const EASY = { id: 'tier-easy', name: 'Easy', dc: 10, adjustment: -2, successes: 1 };
const CHECK = { dc: 15, tiers: [EASY, HARD] };
const ATTRIBUTE = {
  ...CHECK,
  evaluation: { target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add' } },
};
const ACTOR = { getRollData: () => ({ skill: 14 }) };

describe('the task’s difficulty tier', () => {
  it('reads the tier it names, while the check holds it and reads each task', () => {
    assert.equal(gatheringTaskTier(CHECK, { checkTierId: HARD.id }), HARD);
    assert.equal(gatheringTaskTier(CHECK, {}), null);
    assert.equal(
      gatheringTaskTier({ ...CHECK, dcScope: 'system' }, { checkTierId: HARD.id }),
      null
    );
    assert.equal(gatheringTaskTier(CHECK, { checkTierId: 'gone' }), null);
  });

  it('names a tier the check no longer holds as missing, and only one it would read', () => {
    assert.equal(gatheringTaskTierMissing(CHECK, { checkTierId: 'gone' }), true);
    assert.equal(gatheringTaskTierMissing(CHECK, { checkTierId: HARD.id }), false);
    assert.equal(gatheringTaskTierMissing(CHECK, {}), false);
    const system = { ...CHECK, dcScope: 'system' };
    assert.equal(gatheringTaskTierMissing(system, { checkTierId: 'gone' }), false);
  });

  it('reads the task’s own override first, then its tier, then the check', () => {
    const tiered = { checkTierId: HARD.id };
    assert.equal(gatheringBaseDc(CHECK, tiered), HARD.dc);
    assert.equal(gatheringBaseDc(CHECK, { ...tiered, dcOverride: 12 }), 12);
    assert.equal(gatheringBaseDc(CHECK, { checkTierId: 'gone' }), CHECK.dc);
    assert.equal(gatheringBaseDc({ ...CHECK, dcScope: 'system' }, tiered), CHECK.dc);
    const count = { ...CHECK, evaluation: countEvaluation({ required: 4 }) };
    assert.equal(gatheringRequiredCount(count, tiered), HARD.successes);
    assert.equal(gatheringRequiredCount(count, { ...tiered, successesOverride: 3 }), 3);
    assert.equal(gatheringRequiredCount(count, { checkTierId: 'gone' }), 4);
  });

  it('adjusts a character value by the tier, named after it, unless the task overrides it', () => {
    const tiered = { checkTierId: HARD.id };
    assert.equal(gatheringCheckTarget(ATTRIBUTE, tiered, ACTOR).target, 14 + HARD.adjustment);
    assert.equal(
      gatheringCheckTarget(ATTRIBUTE, { ...tiered, adjustmentOverride: 1 }, ACTOR).target,
      15
    );
    assert.equal(gatheringTaskDifficulty(ATTRIBUTE, tiered).label, HARD.name);
    assert.equal(
      gatheringTaskDifficulty(ATTRIBUTE, { ...tiered, adjustmentOverride: 1 }).label,
      ''
    );
    assert.equal(gatheringTargetBasis(ATTRIBUTE, tiered, ACTOR).adjustment.label, HARD.name);
    assert.equal(gatheringTargetBasis(ATTRIBUTE, {}, ACTOR).adjustment, null);
  });

  it('states the Journal’s bands and count from the task’s tier', () => {
    const yieldTier = { id: 't', name: 'Yield', success: true, dc: 0 };
    const low = { id: 'l', name: 'Ruined', success: false, dc: -10 };
    const routed = { ...CHECK, relativeOutcomes: [yieldTier, low] };
    assert.equal(routedOutcomeBand(yieldTier, routed, { checkTierId: EASY.id }), '≥10');
    const count = { ...routed, evaluation: countEvaluation({ required: 4 }) };
    assert.equal(taskCountRequired(count, { checkTierId: EASY.id }), EASY.successes);
  });
});

describe('the stored checkTierId', () => {
  const helpers = {
    img: 'icons/svg/item-bag.svg',
    tagList: () => [],
    conditionIdList: () => [],
    dropRow: (row) => row,
    modifierReferences: () => [],
    clonePlain: (value) => structuredClone(value),
    text: (value, fallback) => (typeof value === 'string' && value.trim()) || fallback,
    itemDrop: (row) => row,
    modifierProvider: () => null,
    plainObjectOrNull: () => null,
    arrayOrEmpty: (value) => (Array.isArray(value) ? value : []),
  };

  it('is kept as stored by the store, library and runtime projections', () => {
    const task = { id: 'a', name: 'Mine', checkTierId: ` ${HARD.id} ` };
    const store = normalizeStoreTask(task, () => 'x', helpers);
    const library = normalizeLibraryTask(task, helpers);
    assert.equal(store.checkTierId, HARD.id);
    assert.equal(library.checkTierId, HARD.id);
    assert.equal(projectRuntimeTask(library, (row) => row).checkTierId, HARD.id);
  });

  it('is absent when blank, so a task without a tier keeps its stored shape', () => {
    for (const checkTierId of [undefined, null, '', '  ', 7]) {
      const store = normalizeStoreTask({ id: 'a', checkTierId }, () => 'x', helpers);
      assert.ok(!Object.hasOwn(store, 'checkTierId'), String(checkTierId));
    }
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

/** A Routed or Simple world whose check holds the two tiers and whose task names `checkTierId`. */
function world(mode, checkTierId, timeRequirement = null) {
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
  check[mode].tiers = structuredClone([EASY, HARD]);
  if (checkTierId) fixture.task.checkTierId = checkTierId;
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

describe('an attempt on a task with a difficulty tier', () => {
  for (const mode of ['routed', 'simple']) {
    it(`${mode}: rolls against its tier, its own override, or the system DC`, async () => {
      const tiered = await attempt(world(mode, HARD.id));
      assert.deepEqual([tiered.record.status, tiered.record.checkResult.data.dc], ['failed', 19]);
      const overridden = world(mode, HARD.id);
      overridden.task.dcOverride = 12;
      const own = await attempt(overridden);
      assert.deepEqual([own.record.status, own.record.checkResult.data.dc], ['succeeded', 12]);
      const deleted = await attempt(world(mode, 'tier-deleted'));
      assert.deepEqual(
        [deleted.record.status, deleted.record.checkResult.data.dc],
        ['succeeded', 15]
      );
      const system = world(mode, HARD.id);
      system.system.gatheringCraftingCheck[mode].dcScope = 'system';
      const flat = await attempt(system);
      assert.deepEqual([flat.record.status, flat.record.checkResult.data.dc], ['succeeded', 15]);
    });
  }

  it('keeps the tier a timed run started with when the tier is retuned or deleted', async () => {
    const edits = {
      retuned: (tiers) => Object.assign(tiers[1], { dc: 5 }),
      deleted: (tiers) => tiers.splice(1, 1),
    };
    for (const [name, edit] of Object.entries(edits)) {
      const fixture = world('routed', HARD.id, { minutes: 1 });
      const result = await attempt(fixture, {
        worldTime: 100,
        matureWorldTime: 200,
        beforeMature: () => edit(fixture.system.gatheringCraftingCheck.routed.tiers),
      });
      assert.deepEqual(
        [result.record.status, result.record.checkResult.data.dc],
        ['failed', 19],
        name
      );
    }
  });
});
