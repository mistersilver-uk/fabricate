/**
 * The E6 iterative keys (`data-models` CraftingSystem 37, Step 4, Recipe 19, Ingredient): Action
 * Adjustments, Recipe Values, Starting Counter Rules and their recipe override, step values, and
 * Character Prerequisite ids. Each is emitted only when authored.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { Ingredient } = await import('../src/models/Ingredient.js');
const { actionListsHold, ITERATIVE_LIBRARY_VERSION, normalizeIterativeLibrary } =
  await import('../src/systems/normalize/iterativeLibrary.js');
const { actionAdjustmentFault } = await import('../src/systems/normalize/iterativeAdjustments.js');
const { startRuleFault } = await import('../src/systems/normalize/iterativeStartRules.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { importModeRefusal } = await import('../src/systems/resolutionModeAvailability.js');

const manager = new CraftingSystemManager(new RecipeManager({}));
const normalizeSystem = (system) => manager._normalizeSystem({ id: 'sys-e6', ...system });
const recipeJson = (data) => new Recipe({ id: 'r-e6', name: 'E6', ...data }).toJSON();
const library = (extra = {}) => normalizeIterativeLibrary({ counters: [], actions: [], ...extra });
const twice = (value, normalize) => normalize(JSON.parse(JSON.stringify(value)));

const HEAT_AT_TEN = { source: 'counter', counterId: 'heat', op: '>=', value: 10 };
const adjustment = (extra = {}) => ({
  id: 'halfCost',
  name: ' Half cost ',
  op: 'multiply',
  target: 'cost',
  amount: '0.5',
  ...extra,
});
const rule = (extra = {}) => ({ id: 'warm', counterId: 'heat', op: 'add', amount: '1', ...extra });
const componentOption = (extra = {}) => ({
  quantity: 2,
  match: { type: 'component', componentId: 'ore' },
  ...extra,
});

describe('an absent key stays absent', () => {
  it('on the library, an action, a recipe, a step and an ingredient option', () => {
    const read = normalizeSystem({ iterative: { counters: [], actions: [{ id: 'stoke' }] } });
    for (const key of ['actionAdjustments', 'recipeValues', 'componentRules']) {
      assert.ok(!Object.hasOwn(read.iterative, key), key);
    }
    assert.ok(!Object.hasOwn(read.iterative.actions[0], 'prerequisiteIds'));
    const json = recipeJson({
      iterative: { counters: [], step: { actions: { mode: 'all' } } },
      steps: [{ id: 's-1', iterative: {} }],
      ingredientSets: [
        { id: 'set', ingredientGroups: [{ id: 'g', options: [componentOption()] }] },
      ],
    });
    assert.ok(!Object.hasOwn(json.iterative, 'prerequisiteIds'));
    assert.ok(!Object.hasOwn(json.steps[0].iterative, 'values'));
    const option = json.ingredientSets[0].ingredientGroups[0].options[0];
    assert.ok(!Object.hasOwn(option, 'startingCounterRules'));
    assert.ok(!Object.hasOwn(new Ingredient(componentOption()).toJSON(), 'startingCounterRules'));
  });

  it('when authored empty, or holding only entries that are dropped', () => {
    const read = library({
      actionAdjustments: [{ id: 'Bad' }],
      recipeValues: [],
      componentRules: [
        { componentId: 'ore', rules: [] },
        { componentId: ' ', rules: [rule()] },
      ],
      actions: [{ id: 'stoke', prerequisiteIds: ['', '  ', 7] }],
    });
    assert.deepEqual(Object.keys(read), ['version', 'counters', 'actions']);
    assert.ok(!Object.hasOwn(read.actions[0], 'prerequisiteIds'));
  });
});

describe('Action Adjustments', () => {
  it('rebuild a well-formed entry with its defaults: from every action, while nothing', () => {
    assert.deepEqual(
      library({ actionAdjustments: [{ ...adjustment(), junk: 1 }] }).actionAdjustments,
      [
        {
          id: 'halfCost',
          name: 'Half cost',
          op: 'multiply',
          target: 'cost',
          counterId: null,
          from: { kind: 'all' },
          amount: '0.5',
          when: { combine: 'all', rules: [] },
        },
      ]
    );
  });

  it('keep a category, an action and a While rule list, and drop a repeated or malformed id', () => {
    const read = library({
      actionAdjustments: [
        adjustment({
          counterId: 'heat',
          from: { kind: 'category', category: ' shaping ', junk: 1 },
          when: { combine: 'any', rules: [HEAT_AT_TEN], junk: 1 },
        }),
        adjustment({ name: 'Repeat' }),
        adjustment({ id: 'Bad' }),
        adjustment({
          id: 'hammerOnly',
          op: 'add',
          target: 'increase',
          from: { kind: 'action', actionId: 'hammer' },
        }),
      ],
    }).actionAdjustments;
    assert.deepEqual(
      read.map((entry) => [entry.id, entry.from, entry.when]),
      [
        [
          'halfCost',
          { kind: 'category', category: 'shaping' },
          { combine: 'any', rules: [HEAT_AT_TEN] },
        ],
        ['hammerOnly', { kind: 'action', actionId: 'hammer' }, { combine: 'all', rules: [] }],
      ]
    );
  });

  it('keep a malformed entry with only its known keys, never coercing it', () => {
    const kept = (extra) => ({ ...adjustment(), ...extra });
    const malformed = [
      [{ op: 'divide', junk: 1 }, 'op', kept({ op: 'divide' })],
      [{ target: 'duration' }, 'target', kept({ target: 'duration' })],
      [{ counterId: 'Bad id' }, 'counterId', kept({ counterId: 'Bad id' })],
      [{ amount: { dice: 2 } }, 'amount', kept({ amount: { dice: 2 } })],
      [{ from: { kind: 'tag', tag: 'x' } }, 'from', kept({ from: { kind: 'tag' } })],
      [
        { from: { kind: 'category', category: ' ' } },
        'from',
        kept({ from: { kind: 'category', category: ' ' } }),
      ],
      [{ from: 'all' }, 'from', kept({ from: 'all' })],
      [
        { when: { combine: 'some', rules: [HEAT_AT_TEN], junk: 1 } },
        'when',
        kept({ when: { combine: 'some', rules: [HEAT_AT_TEN] } }),
      ],
      [{ when: { rules: HEAT_AT_TEN } }, 'when', kept({ when: { rules: HEAT_AT_TEN } })],
    ];
    for (const [extra, fault, expected] of malformed) {
      const raw = adjustment(extra);
      assert.equal(actionAdjustmentFault(raw), fault, JSON.stringify(extra));
      const [read] = library({ actionAdjustments: [raw] }).actionAdjustments;
      assert.deepEqual(read, expected, JSON.stringify(extra));
      assert.equal(actionAdjustmentFault(read), fault, 'a second pass raises the same fault');
    }
  });
});

describe('Recipe Values and step values', () => {
  it('read a default or a step value as a number, an unreadable one as null', () => {
    const read = library({
      recipeValues: [
        { id: 'quench', label: ' Quench ', description: ' Minutes ', defaultValue: '3', junk: 1 },
        { id: 'temper', label: 'Temper', defaultValue: 'hot' },
        { id: 'quench', label: 'Repeat', defaultValue: 9 },
      ],
    });
    assert.deepEqual(read.recipeValues, [
      { id: 'quench', label: 'Quench', description: 'Minutes', defaultValue: 3 },
      { id: 'temper', label: 'Temper', defaultValue: null },
    ]);
    const json = recipeJson({
      steps: [
        {
          id: 's-1',
          iterative: {
            values: [
              { recipeValueId: 'quench', value: '4', junk: 1 },
              { recipeValueId: 'quench', value: 8 },
              { recipeValueId: 'Bad', value: 1 },
              { recipeValueId: 'temper', value: [] },
            ],
          },
        },
      ],
    });
    assert.deepEqual(json.steps[0].iterative.values, [
      { recipeValueId: 'quench', value: 4 },
      { recipeValueId: 'temper', value: null },
    ]);
  });

  it('ride Recipe.iterative.step on a single-step recipe', () => {
    const json = recipeJson({
      iterative: { counters: [], step: { values: [{ recipeValueId: 'quench', value: 2 }] } },
    });
    assert.deepEqual(json.iterative.step.values, [{ recipeValueId: 'quench', value: 2 }]);
  });
});

describe('Character Prerequisite ids', () => {
  it('are trimmed and de-duplicated on an action and a recipe', () => {
    const read = library({
      actions: [{ id: 'stoke', prerequisiteIds: [' strong ', 'strong', 'Keen-1'] }],
    });
    assert.deepEqual(read.actions[0].prerequisiteIds, ['strong', 'Keen-1']);
    const json = recipeJson({
      iterative: { counters: [], prerequisiteIds: ['strong', ' strong'] },
    });
    assert.deepEqual(json.iterative.prerequisiteIds, ['strong']);
  });

  it('are kept as authored when present and not a list, and the action then blocks', () => {
    const read = library({
      counters: [{ id: 'heat', label: 'Heat' }],
      actions: [{ id: 'stoke', label: 'Stoke', prerequisiteIds: 'strong' }],
    });
    assert.equal(read.actions[0].prerequisiteIds, 'strong');
    assert.equal(actionListsHold(read.actions[0]), false);
    const system = { id: 'sys', resolutionMode: 'iterative', iterative: read };
    const codes = evaluateIterativeReadiness(system, []).map(
      (issue) => `${issue.code}@${issue.entityId}`
    );
    assert.ok(codes.includes('iterativeInvalidEntry@stoke'), codes.join(', '));
    const json = recipeJson({ iterative: { counters: [], prerequisiteIds: { id: 'strong' } } });
    assert.deepEqual(json.iterative.prerequisiteIds, { id: 'strong' });
  });
});

describe('Starting Counter Rules', () => {
  it('default per to unit, keep a positive cap per unit and coerce nothing else', () => {
    const read = library({
      componentRules: [
        {
          componentId: 'comp-ore',
          junk: 1,
          rules: [
            rule({ cap: 4, junk: 1 }),
            rule({ id: 'cool', op: 'subtract', per: 'once', cap: 4 }),
            rule({ id: 'zeroCap', cap: 0 }),
            rule({ id: 'oddPer', per: 'each', cap: '2' }),
            rule({ id: 'warm', amount: '9' }),
          ],
        },
        { componentId: 'comp-ore', rules: [rule({ id: 'later' })] },
      ],
    });
    assert.deepEqual(read.componentRules, [
      {
        componentId: 'comp-ore',
        rules: [
          { id: 'warm', counterId: 'heat', op: 'add', amount: '1', per: 'unit', cap: 4 },
          { id: 'cool', counterId: 'heat', op: 'subtract', amount: '1', per: 'once' },
          { id: 'zeroCap', counterId: 'heat', op: 'add', amount: '1', per: 'unit' },
          { id: 'oddPer', counterId: 'heat', op: 'add', amount: '1', per: 'unit', cap: 2 },
        ],
      },
    ]);
  });

  it('keep a malformed rule with only its known keys, per and cap still coerced', () => {
    const malformed = [
      [rule({ counterId: 'Bad id' }), 'counterId'],
      [rule({ op: 'multiply', junk: 1 }), 'op'],
      [rule({ amount: false, per: 'once', cap: 3 }), 'amount'],
    ];
    for (const [raw, fault] of malformed) {
      assert.equal(startRuleFault(raw), fault);
      const [kept] = library({ componentRules: [{ componentId: 'ore', rules: [raw] }] })
        .componentRules[0].rules;
      const { junk: _junk, per: _per, cap: _cap, ...known } = raw;
      assert.deepEqual(kept, { ...known, per: raw.per === 'once' ? 'once' : 'unit' });
      assert.equal(startRuleFault(kept), fault, 'a second pass raises the same fault');
    }
  });
});

describe("a recipe ingredient's override", () => {
  const optionOf = (option, alternatives = null) =>
    recipeJson({
      ingredientSets: [
        {
          id: 'set',
          ingredientGroups: [
            { id: 'g', options: [{ ...option, ...(alternatives && { alternatives }) }] },
          ],
        },
      ],
    }).ingredientSets[0].ingredientGroups[0].options[0];

  it('is kept on a component option, normalized, and an empty one is kept as no change', () => {
    const option = optionOf(componentOption({ startingCounterRules: [rule({ cap: 2, junk: 1 })] }));
    assert.deepEqual(option.startingCounterRules, [
      { id: 'warm', counterId: 'heat', op: 'add', amount: '1', per: 'unit', cap: 2 },
    ]);
    assert.deepEqual(
      optionOf(componentOption({ startingCounterRules: [] })).startingCounterRules,
      []
    );
  });

  it('is dropped on a tag, essence or currency option', () => {
    const others = [
      { quantity: 1, match: { type: 'tags', tags: ['ore'], tagMatch: 'any' } },
      { quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 2 } },
      { quantity: 1, match: { type: 'currency', unit: 'gp', amount: 3 } },
    ];
    for (const other of others) {
      const option = optionOf({ ...other, startingCounterRules: [rule()] });
      assert.ok(!Object.hasOwn(option, 'startingCounterRules'), other.match.type);
    }
  });

  it('is held by no alternative instance on read, however deep', () => {
    const nested = componentOption({
      startingCounterRules: [rule()],
      alternatives: [componentOption({ startingCounterRules: [rule()] })],
    });
    const read = Ingredient.fromJSON(componentOption({ alternatives: [nested] }));
    assert.equal(read.alternatives[0].startingCounterRules, null);
    assert.equal(read.alternatives[0].alternatives[0].startingCounterRules, null);
    assert.equal(read.startingCounterRules, null);
  });

  it('is kept as authored when present and not a list, and a second pass changes nothing', () => {
    for (const value of [{ warm: rule() }, 'warm', 7, true]) {
      const json = recipeJson({
        ingredientSets: [
          {
            id: 'set',
            ingredientGroups: [
              { id: 'g', options: [componentOption({ startingCounterRules: value })] },
            ],
          },
        ],
      });
      assert.deepEqual(
        json.ingredientSets[0].ingredientGroups[0].options[0].startingCounterRules,
        value
      );
      assert.deepEqual(twice(json, recipeJson), json);
    }
  });

  it('keeps a componentRules entry whose rules are not a list as authored, idempotently', () => {
    const authoredRules = [
      { componentId: 'ore', rules: 'warm' },
      { componentId: 'coal', rules: { warm: rule() } },
    ];
    const once = library({ componentRules: authoredRules });
    assert.deepEqual(once.componentRules, authoredRules);
    assert.deepEqual(twice(once, normalizeIterativeLibrary), once);
  });

  it('is dropped inside alternatives[], however deep', () => {
    const nested = componentOption({
      startingCounterRules: [rule()],
      alternatives: [componentOption({ startingCounterRules: [rule()] })],
    });
    const option = optionOf(componentOption(), [nested]);
    assert.ok(!Object.hasOwn(option.alternatives[0], 'startingCounterRules'));
    assert.ok(!Object.hasOwn(option.alternatives[0].alternatives[0], 'startingCounterRules'));
    assert.ok(!Object.hasOwn(option, 'startingCounterRules'));
  });
});

describe('the version and a second normalization', () => {
  const authored = {
    actions: [{ id: 'stoke', prerequisiteIds: ['strong'] }],
    actionAdjustments: [adjustment(), adjustment({ id: 'odd', op: 'divide' })],
    recipeValues: [{ id: 'quench', label: 'Quench', defaultValue: 'x' }],
    componentRules: [
      { componentId: 'ore', rules: [rule({ per: 'once', cap: 2 }), rule({ id: 'bad', op: 'x' })] },
    ],
  };

  it('a library at this version plus one is kept verbatim and refused on import', () => {
    const newer = { ...authored, version: ITERATIVE_LIBRARY_VERSION + 1, counters: [] };
    assert.deepEqual(normalizeIterativeLibrary(newer), newer);
    assert.equal(importModeRefusal({ iterative: newer })?.reason, 'iterativeVersionUnsupported');
  });

  it('changes nothing on a library, a recipe or an ingredient', () => {
    const once = library(authored);
    assert.deepEqual(twice(once, normalizeIterativeLibrary), once);
    const recipe = recipeJson({
      iterative: { counters: [], prerequisiteIds: ['strong'] },
      steps: [{ id: 's-1', iterative: { values: [{ recipeValueId: 'quench', value: 'x' }] } }],
      ingredientSets: [
        {
          id: 'set',
          ingredientGroups: [
            { id: 'g', options: [componentOption({ startingCounterRules: [rule({ op: 'x' })] })] },
          ],
        },
      ],
    });
    assert.deepEqual(twice(recipe, recipeJson), recipe);
  });
});
