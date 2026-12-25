// Highest N: `highest` keeps the `highestModifierCount` best-ranked eligible modifiers.
import assert from 'node:assert/strict';
import test from 'node:test';

const {
  buildCheckModifierContext,
  checkModifierSelection,
  resolveHighestModifierCount,
  resolveSelectedCheckModifiers,
} = await import('../src/systems/checkModifierResolver.js');
const { normalizeCheckModifierSelection } =
  await import('../src/systems/normalize/craftingCheck.js');
const { buildSelectedSystemViewData } =
  await import('../src/ui/svelte/stores/adminSystemInspectorProjection.js');
const { evaluateCheckReadiness } =
  await import('../src/ui/svelte/apps/manager/checks/checksReadiness.js');

const CATALOGUE = [
  { id: 'low', label: 'Low', expression: '@low' },
  { id: 'top', label: 'Top', expression: '@top' },
  { id: 'mid', label: 'Mid', expression: '@mid' },
  { id: 'least', label: 'Least', expression: '@least' },
];
const VALUES = { '@low': 1, '@top': 9, '@mid': 5, '@least': -2 };
const evaluate = (expression) => VALUES[expression] ?? 0;
const ALL_IDS = CATALOGUE.map(({ id }) => id);

class FlatRoll {
  total = 0;

  evaluateSync() {
    this.total = 0;
    return this;
  }
}

function selectedIds(check, activity = 'crafting') {
  const key = {
    crafting: 'craftingCheck',
    salvage: 'salvageCraftingCheck',
    gathering: 'gatheringCraftingCheck',
  }[activity];
  const system = {
    modifiers: CATALOGUE,
    [key]: { defaultModifierPolicy: 'highest', defaultModifierIds: ALL_IDS, ...check },
  };
  const context = buildCheckModifierContext(system, activity, null);
  return resolveSelectedCheckModifiers(context, evaluate, FlatRoll).map(({ id }) => id);
}

test('highest keeps the N best-ranked modifiers, in eligible order, on every activity', () => {
  for (const activity of ['crafting', 'salvage', 'gathering']) {
    assert.deepEqual(selectedIds({ highestModifierCount: 2 }, activity), ['top', 'mid'], activity);
    assert.deepEqual(selectedIds({ highestModifierCount: 3 }, activity), ['low', 'top', 'mid']);
  }
});

test('highest reads an absent or invalid count as 1', () => {
  for (const junk of [undefined, null, 0, -2, 2.5, 'two', Infinity]) {
    assert.deepEqual(selectedIds({ highestModifierCount: junk }), ['top'], String(junk));
    assert.equal(resolveHighestModifierCount({ highestModifierCount: junk }), 1, String(junk));
  }
  assert.equal(resolveHighestModifierCount(undefined), 1);
  assert.equal(resolveHighestModifierCount({ highestModifierCount: 4 }), 4);
  assert.equal(resolveHighestModifierCount({ highestModifierCount: '3' }), 3, 'read as the cap is');
});

test('a count at or above the eligible count applies every eligible modifier', () => {
  assert.deepEqual(selectedIds({ highestModifierCount: 4 }), ALL_IDS);
  assert.deepEqual(selectedIds({ highestModifierCount: 9 }), ALL_IDS);
});

test('the pick cap never leaks into highest, nor the count into the selecting rules', () => {
  assert.deepEqual(selectedIds({ maxModifierPicks: 3 }), ['top']);
  const picks = selectedIds({ defaultModifierPolicy: 'playerPicks', highestModifierCount: 3 });
  assert.deepEqual(picks, ALL_IDS, 'playerPicks is bounded by its own cap alone');
  const capped = selectedIds({
    defaultModifierPolicy: 'playerPicks',
    maxModifierPicks: 1,
    highestModifierCount: 3,
  });
  assert.deepEqual(capped, ['top']);
});

test('the normalizer stores the count only when it is a whole number of at least 2', () => {
  for (const absent of [undefined, null, 0, 1, '1', -3, 2.5, 'x']) {
    const normalized = normalizeCheckModifierSelection({ highestModifierCount: absent }, null);
    assert.ok(!('highestModifierCount' in normalized), String(absent));
  }
  for (const count of [2, 7]) {
    const normalized = normalizeCheckModifierSelection({ highestModifierCount: count }, null);
    assert.equal(normalized.highestModifierCount, count);
  }
  const both = normalizeCheckModifierSelection(
    { defaultModifierPolicy: 'playerPicks', maxModifierPicks: 3, highestModifierCount: 2 },
    null
  );
  assert.equal(both.maxModifierPicks, 3, 'switching rule keeps the cap');
  assert.equal(both.highestModifierCount, 2, 'switching rule keeps the count');
});

test('the inspector projection carries the count raw on all three activity checks', () => {
  const view = buildSelectedSystemViewData(
    {
      id: 'sys',
      name: 'System',
      craftingCheck: { highestModifierCount: 3, maxModifierPicks: 2 },
      salvageCraftingCheck: { highestModifierCount: 2 },
      gatheringCraftingCheck: { highestModifierCount: 4 },
    },
    [],
    [],
    [],
    [],
    []
  );
  assert.deepEqual(
    ['craftingCheck', 'salvageCraftingCheck', 'gatheringCraftingCheck'].map(
      (key) => view[key].highestModifierCount
    ),
    [3, 2, 4]
  );
  assert.equal(view.craftingCheck.maxModifierPicks, 2);
});

test('readiness warns that ranking leaves a transformed entry out only below the count', () => {
  const catalogue = [
    { id: 'ok', label: 'Ok', expression: '2' },
    { id: 'odd', label: 'Odd', expression: '1d6cs>4' },
  ];
  const warns = (highestModifierCount) =>
    evaluateCheckReadiness(
      { rollFormula: '1d20' },
      {
        mode: 'simple',
        modifierContext: {
          catalogue,
          systemPolicy: 'highest',
          defaultModifierIds: ['ok', 'odd'],
          highestModifierCount,
        },
      }
    ).issues.some((entry) => entry.id === 'modifierAverageUnavailable');
  assert.equal(warns(undefined), true, 'one place over two entries ranks one out');
  assert.equal(warns(2), false, 'two places over two entries leave nothing out');
});

test('the selection a stored check hands the Checks view carries its rule, cap and count', () => {
  const stored = { defaultModifierPolicy: 'highest', maxModifierPicks: 3, highestModifierCount: 2 };
  assert.deepEqual(checkModifierSelection({ ...stored, defaultModifierIds: ['top'] }), stored);
  assert.deepEqual(checkModifierSelection(undefined), {
    defaultModifierPolicy: undefined,
    maxModifierPicks: undefined,
    highestModifierCount: undefined,
  });
});
