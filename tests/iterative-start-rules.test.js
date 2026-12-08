/**
 * Starting-counter contributions (`recipes-and-steps` § Starting-counter contributions): what each
 * component a step start consumes adds to the starting value of each counter the recipe tracks,
 * on every step, after the start formulas or the carried values, in a frozen draw order.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { iterativeStartInputs } from '../src/systems/iterative/iterativeStartInputs.js';
import { prepareIterativeStepStart } from '../src/systems/iterative/iterativeStepStart.js';
import { createIterativeStepState } from '../src/systems/iterative/iterativeStepState.js';

import { deepFreeze } from './helpers/iterativeAttemptFixtures.js';
import { forgeLibrary, forgeRecipe } from './helpers/iterativeCommandWorld.js';
import { pf2eCharacter } from './helpers/pf2eRollData.js';
import { scriptedRollDie } from './helpers/scriptedRollDie.js';

const rule = (id, counterId, amount, extra = {}) => ({
  id,
  counterId,
  op: 'add',
  amount,
  per: 'unit',
  ...extra,
});
const consumedOf = (componentId, units, override = null) => ({ componentId, units, override });

/** The forge's two-step terms, `componentRules` and `edit(recipeJson, library)` applied. */
function forgeTerms({ componentRules = [], edit = () => {} } = {}) {
  const library = { ...forgeLibrary(), componentRules };
  const recipe = forgeRecipe({ steps: 2 }).toJSON();
  edit(recipe, library);
  return deepFreeze({ iterative: library, recipe });
}

/** Step 1 ended at heat 5 and fuel 2, as a later step carries it. */
const STEP_ONE_END = deepFreeze(
  createIterativeStepState({
    counters: [
      { counterId: 'heat', value: 5 },
      { counterId: 'fuel', value: 2 },
    ],
    startedWith: [],
  })
);

function begin({ consumed = [], stepIndex = 0, script = [], actor = null, ...terms } = {}) {
  const die = scriptedRollDie(script);
  const run = {
    termsSnapshot: forgeTerms(terms),
    steps: stepIndex > 0 ? [{ iterative: STEP_ONE_END }] : [],
  };
  const result = prepareIterativeStepStart({
    run,
    stepIndex,
    actor,
    rollDie: die.rollDie,
    consumed,
  });
  return { result, die, state: result?.state };
}

const row = (state, counterId) => state.startedWith.find((entry) => entry.counterId === counterId);
const value = (state, counterId) =>
  state.counters.find((entry) => entry.counterId === counterId).value;

describe('the arithmetic', () => {
  it('evaluates a per-unit amount once and multiplies it by the units', () => {
    const { state } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '2')] }],
      consumed: [consumedOf('ore', 3)],
    });
    assert.equal(value(state, 'heat'), 6);
    assert.deepEqual(row(state, 'heat'), {
      counterId: 'heat',
      value: 6,
      formulaValue: null,
      rolls: [],
      clamped: false,
      contributions: [
        { componentId: 'ore', ruleId: 'glow', source: 'component', units: 3, delta: 6, rolls: [] },
      ],
    });
  });

  it('adds a once rule a single time, whatever the units', () => {
    const { state } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '2', { per: 'once' })] }],
      consumed: [consumedOf('ore', 3)],
    });
    assert.equal(value(state, 'heat'), 2);
    assert.equal(row(state, 'heat').contributions[0].delta, 2);
  });

  it('caps the magnitude after the unit multiply', () => {
    const { state } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '2', { cap: 5 })] }],
      consumed: [consumedOf('ore', 3)],
    });
    assert.equal(value(state, 'heat'), 5, 'min(2 × 3, 5), not min(2, 5) × 3');
  });

  it('subtracts under op subtract, the delta negative', () => {
    const { state } = begin({
      componentRules: [
        { componentId: 'ore', rules: [rule('damp', 'fuel', '1', { op: 'subtract' })] },
      ],
      consumed: [consumedOf('ore', 2)],
    });
    assert.equal(value(state, 'fuel'), 4);
    assert.equal(row(state, 'fuel').contributions[0].delta, -2);
  });

  it('rolls a per-unit die once, so 1d4 × 3 draws one d4', () => {
    const { state, die } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '1d4')] }],
      consumed: [consumedOf('ore', 3)],
      script: [3],
    });
    assert.deepEqual(die.requested, [4]);
    assert.equal(value(state, 'heat'), 9);
    assert.deepEqual(row(state, 'heat').contributions[0].rolls, [3]);
  });

  it('holds a subtraction at the counter’s min, the delta still the rule’s own', () => {
    const { state } = begin({
      componentRules: [
        { componentId: 'ore', rules: [rule('damp', 'fuel', '4', { op: 'subtract' })] },
      ],
      consumed: [consumedOf('ore', 2)],
    });
    assert.equal(value(state, 'fuel'), 0, '6 − 8 held to the global 0');
    assert.equal(row(state, 'fuel').clamped, true);
    assert.equal(row(state, 'fuel').contributions[0].delta, -8);
  });

  it('refuses an amount that overflows once multiplied by the units', () => {
    const { result } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '2')] }],
      consumed: [consumedOf('ore', Number.MAX_VALUE)],
    });
    assert.equal(result.refusal.reason, 'expression-invalid');
    assert.deepEqual(result.refusal.detail, { entryId: 'glow', expressionReason: 'non-finite' });
  });

  it('rolls a once die a single time, whatever the units', () => {
    const { state, die } = begin({
      componentRules: [
        { componentId: 'ore', rules: [rule('glow', 'heat', '1d6', { per: 'once' })] },
      ],
      consumed: [consumedOf('ore', 4)],
      script: [5],
    });
    assert.deepEqual(die.requested, [6]);
    assert.equal(value(state, 'heat'), 5);
  });

  it('rolls per consumed row, so two options naming one component roll twice', () => {
    const { state, die } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '1d6')] }],
      consumed: [consumedOf('ore', 1), consumedOf('ore', 2)],
      script: [3, 4],
    });
    assert.deepEqual(die.requested, [6, 6]);
    assert.deepEqual(
      row(state, 'heat').contributions.map((entry) => [entry.units, entry.delta, entry.rolls]),
      [
        [1, 3, [3]],
        [2, 8, [4]],
      ]
    );
  });

  it('holds the value to bounds once more, setting clamped', () => {
    const { state } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('feed', 'fuel', '2')] }],
      consumed: [consumedOf('ore', 3)],
    });
    assert.equal(value(state, 'fuel'), 10, '6 + 6 held to the global 10');
    assert.equal(row(state, 'fuel').clamped, true);
    assert.equal(row(state, 'fuel').contributions[0].delta, 6, 'the delta is the rule’s own');
  });

  it('reads the actor’s live roll data and the starting step’s recipe value', () => {
    const { state } = begin({
      componentRules: [
        {
          componentId: 'ore',
          rules: [
            rule('skill', 'heat', '@actor.system.skills.crafting.rank', { per: 'once' }),
            rule('bonus', 'fuel', '@recipe.bonus', { per: 'once' }),
          ],
        },
      ],
      edit: (recipe, library) => {
        library.recipeValues = [{ id: 'bonus', label: 'Bonus', defaultValue: 1 }];
        recipe.steps[1].iterative.values = [{ recipeValueId: 'bonus', value: 3 }];
      },
      consumed: [consumedOf('ore', 1)],
      stepIndex: 1,
      actor: pf2eCharacter(2),
    });
    assert.equal(value(state, 'heat'), 7, 'carried 5 + rank 2');
    assert.equal(value(state, 'fuel'), 5, 'carried 2 + the step’s 3, not the default 1');
  });
});

describe('the rule source', () => {
  const componentRules = [{ componentId: 'ore', rules: [rule('glow', 'heat', '2')] }];

  it('replaces the component’s rules with the recipe’s override', () => {
    const { state } = begin({
      componentRules,
      consumed: [consumedOf('ore', 1, [rule('feed', 'fuel', '1')])],
    });
    assert.equal(value(state, 'heat'), 0);
    assert.equal(Object.hasOwn(row(state, 'heat'), 'contributions'), false);
    assert.deepEqual(row(state, 'fuel').contributions, [
      { componentId: 'ore', ruleId: 'feed', source: 'recipe', units: 1, delta: 1, rolls: [] },
    ]);
  });

  it('changes nothing under an empty override', () => {
    const { state } = begin({ componentRules, consumed: [consumedOf('ore', 2, [])] });
    assert.deepEqual(state.counters, [
      { counterId: 'heat', value: 0 },
      { counterId: 'fuel', value: 6 },
    ]);
  });

  it('draws no die for a rule on a counter the recipe does not track', () => {
    const { result, die } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('spark', 'edge', '1d6')] }],
      consumed: [consumedOf('ore', 2)],
    });
    assert.deepEqual(die.requested, []);
    assert.ok(result.state.startedWith.every((entry) => !Object.hasOwn(entry, 'contributions')));
  });

  it('still contributes to a locked counter', () => {
    const { state } = begin({
      componentRules,
      edit: (recipe) => {
        recipe.steps[0].iterative.lockedCounterIds = ['heat'];
      },
      consumed: [consumedOf('ore', 1)],
    });
    assert.equal(value(state, 'heat'), 2);
  });

  it('fails closed on a rule kept as authored', () => {
    const { result, die } = begin({
      componentRules: [
        { componentId: 'ore', rules: [rule('glow', 'heat', '1d6'), { id: 'bad', per: 'unit' }] },
      ],
      consumed: [consumedOf('ore', 1)],
    });
    assert.equal(result.refusal.reason, 'invalid-entry');
    assert.deepEqual(result.refusal.detail, { entryId: 'bad', kind: 'startRule' });
    assert.deepEqual(die.requested, [], 'it refuses before any die');
  });
});

describe('a later step', () => {
  it('adds to the carried value', () => {
    const { state } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '2')] }],
      consumed: [consumedOf('ore', 1)],
      stepIndex: 1,
    });
    assert.equal(value(state, 'heat'), 7);
    assert.equal(row(state, 'heat').formulaValue, null);
    assert.equal(row(state, 'heat').contributions[0].delta, 2);
  });

  it('refuses a contribution that does not evaluate, so the start consumes nothing', () => {
    const { result } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '@counter.heat')] }],
      consumed: [consumedOf('ore', 1)],
      stepIndex: 1,
    });
    assert.equal(result.refusal.success, false);
    assert.equal(result.refusal.reason, 'expression-invalid');
    assert.equal(result.refusal.detail.entryId, 'glow');
  });

  it('refuses an amount that comes to infinity, with the reason that names it', () => {
    const { result } = begin({
      componentRules: [{ componentId: 'ore', rules: [rule('glow', 'heat', '1e308')] }],
      consumed: [consumedOf('ore', 2)],
      stepIndex: 1,
    });
    assert.deepEqual(result.refusal.detail, { entryId: 'glow', expressionReason: 'non-finite' });
  });
});

describe('a negative amount', () => {
  const startsAt = (rules, units = 1) =>
    value(
      begin({
        componentRules: [{ componentId: 'ore', rules }],
        consumed: [consumedOf('ore', units)],
        stepIndex: 1,
      }).state,
      'heat'
    );

  it('is signed through the op, so adding it lowers the counter and subtracting it raises it', () => {
    assert.equal(startsAt([rule('glow', 'heat', '1 - 3')]), 3, '5 + (-2)');
    assert.equal(startsAt([rule('glow', 'heat', '1 - 3', { op: 'subtract' })]), 7, '5 - (-2)');
  });

  it('is held at 0 by a floored rule, so a subtract of -2 subtracts nothing', () => {
    assert.equal(startsAt([rule('glow', 'heat', '1 - 3', { floorAtZero: true })]), 5);
    assert.equal(
      startsAt([rule('glow', 'heat', '1 - 3', { op: 'subtract', floorAtZero: true })]),
      5
    );
  });

  it('leaves a floored rule whose amount is positive as it was', () => {
    assert.equal(startsAt([rule('glow', 'heat', '2', { floorAtZero: true })]), 7);
  });

  it('is floored before the units multiply it, and records the floored delta', () => {
    const { state } = begin({
      componentRules: [
        { componentId: 'ore', rules: [rule('glow', 'heat', '1 - 3', { floorAtZero: true })] },
      ],
      consumed: [consumedOf('ore', 3)],
      stepIndex: 1,
    });
    assert.equal(value(state, 'heat'), 5);
    assert.equal(row(state, 'heat').contributions[0].delta, 0);
  });
});

describe('the draw order', () => {
  it('rolls every start formula, then each instance’s contributions by consumption then rule', () => {
    const { state, die } = begin({
      componentRules: [
        {
          componentId: 'ore',
          rules: [rule('r1', 'fuel', '1d8'), rule('r2', 'heat', '1d6'), rule('r3', 'heat', '1d12')],
        },
        { componentId: 'coal', rules: [rule('r4', 'heat', '1d10')] },
      ],
      edit: (recipe) => {
        recipe.iterative.counters[0].startFormula = '1d4';
      },
      consumed: [consumedOf('ore', 1, null), consumedOf('coal', 1, null)],
      script: [1, 2, 3, 4, 5],
    });
    assert.deepEqual(die.requested, [4, 6, 12, 10, 8]);
    assert.deepEqual(
      row(state, 'heat').contributions.map((entry) => [entry.ruleId, entry.rolls]),
      [
        ['r2', [2]],
        ['r3', [3]],
        ['r4', [4]],
      ]
    );
    assert.equal(value(state, 'heat'), 1 + 2 + 3 + 4);
  });
});

describe('the persisted shape', () => {
  it('writes no contributions key on a start with none', () => {
    const { state } = begin({ consumed: [consumedOf('ore', 2)] });
    assert.deepEqual(state.startedWith, [
      { counterId: 'heat', value: 0, formulaValue: null, rolls: [], clamped: false },
      { counterId: 'fuel', value: 6, formulaValue: null, rolls: [], clamped: false },
    ]);
  });
});

describe('iterativeStartInputs', () => {
  const ore = { quantity: 2, match: { type: 'component', componentId: 'ore' } };
  const override = [rule('feed', 'fuel', '1')];
  const coal = {
    quantity: 1,
    match: { type: 'component', componentId: 'coal' },
    startingCounterRules: override,
  };
  const tagged = { quantity: 1, match: { type: 'tags', tags: ['metal'] } };

  it('rows one entry per component option the consumption used, its units summed', () => {
    const plan = [
      { item: { id: 'a' }, quantity: 1, ingredient: ore },
      { item: { id: 't' }, quantity: 1, ingredient: tagged },
      { item: { id: 'b' }, quantity: 1, ingredient: ore },
      { item: { id: 'c' }, quantity: 1, ingredient: coal },
    ];
    assert.deepEqual(iterativeStartInputs({ craftSelection: { plan } }), {
      consumed: [
        { componentId: 'ore', units: 2, override: null },
        { componentId: 'coal', units: 1, override },
      ],
    });
  });

  it('gives a tag option no row, so it contributes nothing', () => {
    const plan = [{ item: { id: 't' }, quantity: 3, ingredient: tagged }];
    assert.deepEqual(iterativeStartInputs({ craftSelection: { plan } }), { consumed: [] });
    assert.deepEqual(iterativeStartInputs({}), { consumed: [] });
  });

  it('keeps two options naming one component as two rows', () => {
    const again = { quantity: 1, match: { type: 'component', componentId: 'ore' } };
    const plan = [
      { item: { id: 'a' }, quantity: 2, ingredient: ore },
      { item: { id: 'b' }, quantity: 1, ingredient: again },
    ];
    assert.deepEqual(iterativeStartInputs({ craftSelection: { plan } }).consumed, [
      { componentId: 'ore', units: 2, override: null },
      { componentId: 'ore', units: 1, override: null },
    ]);
  });

  it('gives essence, currency and ingredient-less rows, and zero units, no row', () => {
    const plan = [
      {
        item: { id: 'e' },
        quantity: 1,
        ingredient: { match: { type: 'essence', essenceId: 'fire' } },
      },
      { item: { id: 'g' }, quantity: 5, ingredient: { match: { type: 'currency', unit: 'gp' } } },
      { item: { id: 'x' }, quantity: 1 },
      { item: { id: 'z' }, quantity: 0, ingredient: ore },
    ];
    assert.deepEqual(iterativeStartInputs({ craftSelection: { plan } }), { consumed: [] });
  });

  it('rows an alternative by its own component, with no override', () => {
    const alternative = { quantity: 1, match: { type: 'component', componentId: 'slag' } };
    const plan = [{ item: { id: 's' }, quantity: 1, ingredient: alternative }];
    assert.deepEqual(iterativeStartInputs({ craftSelection: { plan } }).consumed, [
      { componentId: 'slag', units: 1, override: null },
    ]);
  });
});
