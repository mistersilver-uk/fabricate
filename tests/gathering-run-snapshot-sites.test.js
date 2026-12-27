/**
 * Each engine site that reads the gathering check resolves a stored run against its start
 * snapshot: an edit made after start reaches none of them, while modifier catalogue values stay
 * live.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { snapshotWorld, startCheck } from './helpers/gatheringRunSnapshotWorld.js';

const CATALOGUE = () => [
  { id: 'med', label: 'Medicine', expression: '@med' },
  { id: 'alch', label: 'Alchemy', expression: '@alch' },
];

const IRON = { id: 'r-a', componentId: 'comp-a', quantity: 1 };
const BARREN = {
  id: 'group-b',
  name: 'Barren',
  checkOutcomeIds: ['tier-Barren'],
  results: [{ ...IRON, id: 'r-b' }],
};

function awardedResults(world) {
  return world.calls.create.flatMap((payload) =>
    payload.resultGroups.flatMap((group) => group.results.map((result) => result.id))
  );
}

test('a progressive run rolls the formula and awards by the mode it started with', async () => {
  const progressive = { rollFormula: '1d20', awardMode: 'equal' };
  const world = snapshotWorld({
    check: { progressive },
    task: {
      resolutionMode: 'progressive',
      resultGroups: [{ id: 'group-a', name: 'Iron', results: [IRON, { ...IRON, id: 'r-c' }] }],
    },
  });
  await world.start();
  world.system.gatheringCraftingCheck.progressive = { rollFormula: '', awardMode: 'partial' };
  await world.mature(18);

  assert.equal(world.lastRun().status, 'succeeded');
  assert.deepEqual(awardedResults(world), [IRON.id], 'equal awards only the stage the roll met');
});

test('a run plans tool breakage with the check breakage it started with', async () => {
  const checkBreakage = { triggers: [{ id: 'trigger-a', when: 'natural', value: 1 }] };
  const check = startCheck();
  check.routed.checkBreakage = checkBreakage;
  const world = snapshotWorld({ check, task: { toolIds: ['tool-pick'] } });
  await world.start();
  world.system.gatheringCraftingCheck.routed.checkBreakage = { triggers: [] };
  await world.mature();

  assert.deepEqual(world.calls.planTools[0].checkBreakage, checkBreakage);
});

// The start selection adds Medicine (+3), so a die of 10 meets dc 13 only with it applied.
function modifierWorld() {
  const check = startCheck({ defaultModifierPolicy: 'addAll', defaultModifierIds: ['med'] });
  check.routed.dc = 13;
  return snapshotWorld({ check, system: { modifiers: CATALOGUE() } });
}

for (const [name, edit, status] of [
  [
    'a run keeps the modifier selection and policy it started with',
    (system) => {
      system.gatheringCraftingCheck.defaultModifierIds = [];
      system.gatheringCraftingCheck.defaultModifierPolicy = 'bySubject';
    },
    'succeeded',
  ],
  [
    'a run reads the live value of a modifier it selected',
    (system) => {
      system.modifiers[0].expression = '@alch';
    },
    'failed',
  ],
  [
    'a run drops a selected modifier deleted from the catalogue',
    (system) => {
      system.modifiers.shift();
    },
    'failed',
  ],
]) {
  test(name, async () => {
    const world = modifierWorld();
    await world.start();
    edit(world.system);
    await world.mature(10);
    assert.equal(world.lastRun().status, status);
  });
}

test('a failed run awards its failure results by the policy it started with', async () => {
  const world = snapshotWorld({
    check: startCheck({ failureResultPolicy: 'perRecord' }),
    task: {
      resultGroups: [
        { id: 'group-a', name: 'Iron', checkOutcomeIds: ['tier-Iron'], results: [IRON] },
        BARREN,
      ],
    },
  });
  await world.start();
  world.system.gatheringCraftingCheck.failureResultPolicy = 'never';
  await world.mature(5);

  assert.equal(world.lastRun().status, 'failed');
  assert.deepEqual(
    awardedResults(world),
    BARREN.results.map((result) => result.id)
  );
});
