/** An Action Adjustment's category `from` matches an action category ignoring case and surrounding space. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { action, cost, deepFreeze, library, state } from './helpers/iterativeAttemptFixtures.js';
import { KINDLED, KINDLED_ROW, kindledOwned } from './helpers/kindledAdjustments.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { actionCategoryKey } = await import('../src/systems/iterative/actionCategory.js');
const { carriedAdjustmentIds } = await import('../src/systems/iterative/adjustmentReadiness.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeTermsEntry } = await import('../src/systems/iterative/iterativeTerms.js');
const { resolveAttempt } = await import('../src/systems/iterative/resolveAttempt.js');
const { fromMatchesAction } = await import('../src/systems/normalize/iterativeAdjustments.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');
const { sameCategory } =
  await import('../src/ui/svelte/apps/manager/iterative/actionCategories.js');

const from = (category) => ({ kind: 'category', category });
const heldBy = (categories) => ({ id: 'work', categories });

describe('fromMatchesAction on a category', () => {
  it('matches a category differing only in case or surrounding space, not a longer name', () => {
    for (const held of [
      ['fire'],
      [' Fire '],
      ['FIRE'],
      ['Fire'],
      ['x', 'FIRE'],
      [null, ' fire '],
    ]) {
      assert.equal(fromMatchesAction(from('Fire'), heldBy(held)), true, JSON.stringify(held));
    }
    for (const held of [['Fireball'], ['Fir'], ['fi re'], ['smith ing']]) {
      assert.equal(fromMatchesAction(from('Fire'), heldBy(held)), false, JSON.stringify(held));
    }
    assert.equal(fromMatchesAction(from('Smithing'), heldBy(['smith ing'])), false);
  });

  it('never matches a blank key, even against blank categories', () => {
    for (const key of ['', ' '.repeat(3), null, undefined, 5]) {
      assert.equal(fromMatchesAction(from(key), heldBy(['', '  ', null])), false, String(key));
    }
  });

  it('is false, and does not throw, for categories that are not a list of names', () => {
    assert.equal(fromMatchesAction(from('Fire'), heldBy([null, 5, {}, undefined])), false);
    for (const held of [undefined, null, 'fire', {}, 5]) {
      assert.equal(fromMatchesAction(from('Fire'), heldBy(held)), false, String(held));
    }
    assert.equal(fromMatchesAction(from('Fire'), null), false);
  });

  it('folds letters with toLowerCase only', () => {
    assert.equal(fromMatchesAction(from('É'), heldBy(['é'])), true);
    assert.equal(fromMatchesAction(from('ß'), heldBy(['SS'])), false);
  });

  it('leaves the all and action branches alone', () => {
    assert.equal(fromMatchesAction({ kind: 'all' }, heldBy([])), true);
    assert.equal(fromMatchesAction({ kind: 'action', actionId: 'work' }, heldBy([])), true);
    assert.equal(fromMatchesAction({ kind: 'action', actionId: 'rest' }, heldBy([])), false);
  });

  it('does not mutate its inputs', () => {
    const source = deepFreeze({ from: from(' Fire'), action: heldBy([' fire ']) });
    assert.equal(fromMatchesAction(source.from, source.action), true);
    assert.deepEqual(source.action.categories, [' fire ']);
    assert.equal(source.from.category, ' Fire');
  });
});

describe('actionCategoryKey', () => {
  it('trims and lowercases a name, and is empty for a non-string', () => {
    assert.equal(actionCategoryKey('  Fire '), 'fire');
    for (const value of [null, undefined, 5, {}, []]) {
      assert.equal(actionCategoryKey(value), '', String(value));
    }
  });

  it('equals the Crafting Action editor fold for the same inputs', () => {
    const inputs = [
      'Fire',
      ' fire ',
      'FIRE',
      '',
      '  ',
      'É',
      'é',
      'ß',
      'SS',
      'a b',
      'A  B',
      null,
      5,
    ];
    for (const left of inputs) {
      for (const right of inputs) {
        assert.equal(
          actionCategoryKey(left) === actionCategoryKey(right),
          sameCategory(left, right),
          `${left} / ${right}`
        );
      }
    }
  });
});

describe('stored data', () => {
  const adjustment = (category) => ({
    id: 'fireproof',
    name: 'Fireproof',
    op: 'multiply',
    target: 'cost',
    counterId: null,
    from: from(category),
    amount: '0.5',
  });

  it('trims but never folds: from category and action categories keep their authored case', () => {
    const raw = deepFreeze({
      counters: [{ id: 'fuel', label: 'Fuel', limit: 'none' }],
      actions: [
        { id: 'work', label: 'Work', categories: ['fire', ' FIRE '], check: 'none', costs: [] },
      ],
      actionAdjustments: [adjustment('  Fire ')],
    });
    const normalized = normalizeIterativeLibrary(raw);
    assert.equal(normalized.actionAdjustments[0].from.category, 'Fire');
    assert.deepEqual(normalized.actions[0].categories, ['fire', 'FIRE']);
  });
});

describe('one fixture, one answer across the engine', () => {
  const LIB = {
    counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
    actions: [
      {
        id: 'work',
        label: 'Work',
        categories: ['fire'],
        check: 'none',
        availability: { rules: [] },
        costs: [{ id: 'burn', counterId: 'heat', amount: '2' }],
        effects: [],
      },
    ],
    statuses: [KINDLED],
    actionAdjustments: [
      kindledOwned({
        id: 'fireproof',
        name: 'Fireproof',
        op: 'multiply',
        target: 'cost',
        counterId: null,
        from: from('Fire'),
        amount: '0.5',
      }),
    ],
  };
  const recipe = (id = 'r') => ({
    id,
    name: 'Blade',
    craftingSystemId: 'sys',
    iterative: {
      counters: [{ counterId: 'heat', start: 2, target: 12 }],
      step: {
        actions: { mode: 'only', actionIds: ['work'] },
        success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
      },
    },
    ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
    resultGroups: [{ id: 'g', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] }],
  });
  const system = (lib) => ({
    id: 'sys',
    name: 'Forge',
    resolutionMode: 'iterative',
    features: { multiStepRecipes: true },
    craftingCheck: { routed: {} },
    iterative: normalizeIterativeLibrary(lib),
  });

  it('matches, carries, does not warn, snapshots and halves the cost', () => {
    const sys = system(LIB);
    const [work] = sys.iterative.actions;
    assert.equal(fromMatchesAction(sys.iterative.actionAdjustments[0].from, work), true);
    assert.deepEqual([...carriedAdjustmentIds(sys.iterative, [work])], ['fireproof']);
    const codes = evaluateIterativeReadiness(sys, [new Recipe(recipe())]).map(
      (issue) => issue.code
    );
    assert.ok(!codes.includes('iterativeAdjustmentMatchesNothing'), codes.join(', '));
    const { iterative } = iterativeTermsEntry(new Recipe(recipe()), sys, null);
    assert.deepEqual(
      iterative.actionAdjustments.map((entry) => [entry.id, entry.from.category]),
      [['fireproof', 'Fire']]
    );
    assert.deepEqual(iterative.actions[0].categories, ['fire']);
    const input = deepFreeze({
      state: state({ values: { fuel: 9 }, statuses: [KINDLED_ROW] }),
      action: {
        ...action({ id: 'work', categories: ['fire'] }),
        costs: [cost('burn', 'fuel', '2')],
      },
      stepTerms: library({
        statuses: sys.iterative.statuses,
        actionAdjustments: sys.iterative.actionAdjustments,
      }),
    });
    const result = resolveAttempt({ ...input, check: null, rollDie: () => 1 });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.deepEqual(result.entry.paid, [{ counterId: 'fuel', delta: -1 }]);
  });

  it('still warns on the twin that names a different category', () => {
    const sys = system({ ...LIB, actions: [{ ...LIB.actions[0], categories: ['Fireball'] }] });
    assert.deepEqual([...carriedAdjustmentIds(sys.iterative, sys.iterative.actions)], []);
    const codes = evaluateIterativeReadiness(sys, [new Recipe(recipe())]).map(
      (issue) => issue.code
    );
    assert.ok(codes.includes('iterativeAdjustmentMatchesNothing'));
  });
});
