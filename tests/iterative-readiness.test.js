/** The iterative structural readiness codes (`resolution-modes` § Iterative Validation). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  HEAT_AT_TEN,
  READINESS_LIBRARY,
  READINESS_RECIPE,
  readinessSystem,
  clone,
  codesAfter,
  ON_RECIPE,
  ON_HEAT,
  ON_STOKE,
  assertRaisedOn,
  step,
  componentOption,
  currencyOption,
  material,
  cost,
  relativeRouted,
  MULTIPLY,
  prerequisiteStore,
  adjustment,
  startRule,
  useOre,
  addressesOf,
  multiStepRecipe,
} from './helpers/iterativeReadinessFixtures.js';

const { Recipe } = await import('../src/models/Recipe.js');
const { ITERATIVE_LIBRARY_VERSION } = await import('../src/systems/normalize/iterativeLibrary.js');
const {
  evaluateIterativeReadiness,
  ITERATIVE_READINESS_CODES,
  iterativeStepModeIssues,
  needsIterativeSetup,
} = await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');

/** Each code with one minimal edit that raises it. */
const FIRES = {
  iterativeNoCounters: ({ recipe }) => {
    recipe.iterative.counters = [];
  },
  iterativeNoSuccessRule: ({ recipe }) => {
    step(recipe).success = [];
  },
  iterativeUnknownCounter: ({ recipe }) => {
    step(recipe).lockedCounterIds = ['cold'];
  },
  iterativeUnknownAction: ({ recipe }) => {
    step(recipe).actions.actionIds = ['quench'];
  },
  iterativeNoAllowedActions: ({ recipe }) => {
    step(recipe).actions = { mode: 'only', actionIds: [] };
  },
  iterativeInvalidNumber: ({ recipe }) => {
    recipe.iterative.counters[0].start = 'warm';
  },
  iterativeBoundsInverted: ({ recipe }) => {
    Object.assign(recipe.iterative.counters[0], { min: 15, max: 5 });
  },
  iterativeStartOutOfBounds: ({ recipe }) => {
    recipe.iterative.counters[0].start = 25;
  },
  iterativeInvalidRule: ({ recipe }) => {
    step(recipe).failure = [{ source: 'mystery' }];
  },
  iterativeInvalidEntry: ({ recipe }) => {
    recipe.resultGroups[0].producedWhen = [{ end: 'sideways' }];
  },
  iterativeCheckUnavailable: () => ({ craftingCheck: { routed: {} } }),
  iterativeActionCheckUnavailable: () => ({ craftingCheck: { routed: {} } }),
  iterativeMultiStepOff: ({ recipe }) => {
    recipe.steps = [
      {
        id: 's-1',
        name: 'Heat',
        iterative: step(recipe),
        ingredientSets: recipe.ingredientSets,
        resultGroups: recipe.resultGroups,
      },
    ];
    return { features: { multiStepRecipes: false } };
  },
  iterativeSuccessLineOnFailureGroup: ({ recipe }) => {
    recipe.resultGroups[1].producedWhen = [{ end: 'success', rules: [HEAT_AT_TEN] }];
  },
  iterativeFinalStepProducesNothing: ({ recipe }) => {
    recipe.resultGroups[0].producedWhen = [{ end: 'failure' }];
  },
  iterativeUnknownCheckOutcome: ({ library }) => {
    library.actions[0].effects[0].when.checkOutcomeIds = ['crit'];
  },
  iterativeVersionUnsupported: () => ({
    iterative: { version: ITERATIVE_LIBRARY_VERSION + 1, counters: 'opaque' },
  }),
  iterativeUnknownMaterial: ({ library }) => {
    library.actions[0].materials = [material(componentOption('ghost'))];
    return { components: [{ id: 'coal' }] };
  },
  iterativeMaterialCurrencyOff: ({ library }) => {
    library.actions[0].materials = [material(currencyOption('gp'))];
  },
  iterativeSessionSupplyInvalid: ({ library }) => {
    library.sessionSupply = { mode: 'time', every: 0 };
  },
  iterativeCheckLandingUnknown: ({ library }) => {
    library.check = { enabled: false, landingOutcomeId: 'ghost' };
  },
  iterativeUnknownDifficultyTier: ({ library }) => {
    library.actions[0].difficulty = { tierId: 'ghost' };
    return { craftingCheck: { routed: relativeRouted() } };
  },
  iterativeDifficultyInvalidForKind: ({ library }) => {
    library.actions[0].difficulty = { adjustment: 0 };
    return { craftingCheck: { routed: relativeRouted(MULTIPLY) } };
  },
  iterativeUnknownPrerequisite: ({ library }) => {
    library.actions[0].prerequisiteIds = ['strong'];
    return { references: prerequisiteStore('wise') };
  },
  iterativeInvalidAdjustment: ({ library }) => {
    library.actionAdjustments = [adjustment({ op: 'divide' })];
  },
  iterativeAdjustmentMatchesNothing: ({ library }) => {
    library.actionAdjustments = [adjustment({ counterId: 'cold' })];
  },
  iterativeInvalidRecipeValue: ({ library }) => {
    library.recipeValues = [{ id: 'temper', label: 'Temper', defaultValue: 'hot' }];
  },
  iterativeUnknownRecipeValue: ({ library }) => {
    cost(library).amount = '@recipe.temper';
  },
  iterativeStepValueUnused: ({ recipe }) => {
    step(recipe).values = [{ recipeValueId: 'temper', value: 2 }];
  },
  iterativeInvalidStartRule: ({ library, recipe }) => {
    library.componentRules = [{ componentId: 'ore', rules: [startRule({ op: 'divide' })] }];
    useOre(recipe);
  },
};

describe('each readiness code fires on its minimal input and not on its corrected twin', () => {
  it('the corrected twin raises nothing', () => {
    assert.deepEqual(codesAfter(), []);
  });

  for (const [code, edit] of Object.entries(FIRES)) {
    it(code, () => {
      assert.ok(codesAfter(edit).includes(code), codesAfter(edit).join(', ') || 'no issue');
    });
  }
});

describe('the other inputs each code reads', () => {
  const effect = (library) => library.actions[0].effects[0];
  const cases = {
    'a Counter Instance naming no library counter': [
      'iterativeUnknownCounter',
      ON_RECIPE,
      ({ recipe }) => {
        recipe.iterative.counters.push({ counterId: 'cold' });
      },
    ],
    'a rule naming no Counter Instance': [
      'iterativeUnknownCounter',
      ON_RECIPE,
      ({ recipe }) => {
        step(recipe).success.push({ ...HEAT_AT_TEN, counterId: 'cold' });
      },
    ],
    'a library cost naming no counter': [
      'iterativeUnknownCounter',
      ON_STOKE,
      ({ library }) => {
        cost(library).counterId = 'cold';
      },
    ],
    'a previousAction naming no action': [
      'iterativeUnknownAction',
      ON_RECIPE,
      ({ recipe }) => {
        step(recipe).failure.push({ source: 'previousAction', actionIds: ['quench'] });
      },
    ],
    'a Counter Instance startFormula that is not an expression': [
      'iterativeInvalidNumber',
      ON_RECIPE,
      ({ recipe }) => {
        recipe.iterative.counters[0].startFormula = {};
      },
    ],
    'a library counter with a non-finite bound': [
      'iterativeInvalidNumber',
      ON_HEAT,
      ({ library }) => {
        library.counters[0].max = 'lots';
      },
    ],
    'a library counter whose bounds are inverted': [
      'iterativeBoundsInverted',
      ON_HEAT,
      ({ library }) => Object.assign(library.counters[0], { min: 30, max: 20 }),
    ],
    'an unparseable availability rule': [
      'iterativeInvalidRule',
      ON_STOKE,
      ({ library }) => {
        library.actions[0].availability.rules.push({ source: 'counter', op: '>' });
      },
    ],
    'an unparseable cost': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        cost(library).counterId = 'Bad id';
      },
    ],
    'a non-boolean effect success': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        effect(library).when.success = 'true';
      },
    ],
    'a non-array effect checkOutcomeIds': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        effect(library).when.checkOutcomeIds = 'hit';
      },
    ],
    'an effect checkOutcomeIds entry that is not an id': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        effect(library).when.checkOutcomeIds = ['hit', 5];
      },
    ],
    'a previousAction id that is not an id': [
      'iterativeInvalidRule',
      ON_RECIPE,
      ({ recipe }) => {
        step(recipe).failure = [{ source: 'previousAction', actionIds: ['stoke', 5] }];
      },
    ],
    'a non-array effect rule list': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        effect(library).when.rules = HEAT_AT_TEN;
      },
    ],
    'a non-array availability rule list': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        library.actions[0].availability.rules = HEAT_AT_TEN;
      },
    ],
    'a non-array cost list': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        library.actions[0].costs = {};
      },
    ],
    'a non-array effect list': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        library.actions[0].effects = 'warm';
      },
    ],
    'an out-of-enum check': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        library.actions[0].check = 'always';
      },
    ],
    'an out-of-enum limit': [
      'iterativeInvalidEntry',
      ON_HEAT,
      ({ library }) => {
        library.counters[0].limit = 'unbounded';
      },
    ],
    'an out-of-enum combine': [
      'iterativeInvalidEntry',
      ON_STOKE,
      ({ library }) => {
        library.actions[0].availability.combine = 'most';
      },
    ],
    'a non-array hiddenCounterIds': [
      'iterativeInvalidEntry',
      ON_RECIPE,
      ({ recipe }) => {
        step(recipe).hiddenCounterIds = 'heat';
      },
    ],
    'a lockedCounterIds entry that is not an id': [
      'iterativeInvalidEntry',
      ON_RECIPE,
      ({ recipe }) => {
        step(recipe).lockedCounterIds = ['heat', 5];
      },
    ],
    'a non-array actions.actionIds under only': [
      'iterativeInvalidEntry',
      ON_RECIPE,
      ({ recipe }) => {
        Object.assign(step(recipe).actions, { mode: 'only', actionIds: 'stoke' });
      },
    ],
    'an actions.actionIds entry that is not an id': [
      'iterativeInvalidEntry',
      ON_RECIPE,
      ({ recipe }) => {
        step(recipe).actions.actionIds = ['stoke', 'Bad id'];
      },
    ],
    'an actions value that is not an object': [
      'iterativeInvalidEntry',
      ON_RECIPE,
      ({ recipe }) => {
        step(recipe).actions = 'all';
      },
    ],
    'an out-of-enum actions.mode': [
      'iterativeInvalidEntry',
      ON_RECIPE,
      ({ recipe }) => {
        step(recipe).actions.mode = 'some';
      },
    ],
  };

  for (const [name, [code, scope, edit]] of Object.entries(cases)) {
    it(`${code}: ${name}`, () => {
      assertRaisedOn(edit, code, scope);
    });
  }

  it('raises no library bounds issue under limit none, whose bounds are unread', () => {
    const unread = ({ library }) =>
      Object.assign(library.counters[0], { limit: 'none', min: 30, max: 20 });
    assert.ok(
      !codesAfter(unread).includes('iterativeBoundsInverted'),
      codesAfter(unread).join(', ')
    );
  });

  it('reads the effective perRecipe bounds, and not the unread ones under none', () => {
    const inverted = ({ recipe }) => Object.assign(recipe.iterative.counters[0], { max: -1 });
    assert.ok(
      codesAfter(inverted).includes('iterativeBoundsInverted'),
      'counter min 0 against max -1'
    );
    const unread = ({ library, recipe }) => {
      library.counters[0].limit = 'none';
      inverted({ recipe });
    };
    assert.ok(!codesAfter(unread).includes('iterativeBoundsInverted'));
  });

  it('raises nothing for a system in another mode', () => {
    const sys = { ...readinessSystem(), resolutionMode: 'simple' };
    const recipe = clone(READINESS_RECIPE);
    recipe.iterative.counters = [];
    assert.deepEqual(evaluateIterativeReadiness(sys, [new Recipe(recipe)]), []);
  });
});

describe('needsIterativeSetup and the step-mode issue', () => {
  it('reads exactly the two setup codes', () => {
    const issues = (code) => [{ code }];
    assert.equal(needsIterativeSetup(issues('iterativeNoCounters')), true);
    assert.equal(needsIterativeSetup(issues('iterativeNoSuccessRule')), true);
    const others = ITERATIVE_READINESS_CODES.filter(
      (code) => !/NoCounters|NoSuccessRule/u.test(code)
    );
    assert.equal(others.length, ITERATIVE_READINESS_CODES.length - 2);
    assert.ok(others.every((code) => !needsIterativeSetup(issues(code))));
  });

  it('asks one ingredient set per step, waived when completeness is', () => {
    const steps = [
      { name: 'Heat', ingredientSets: [{}] },
      { name: '', ingredientSets: [] },
      { name: 'Quench', ingredientSets: [{}, {}] },
    ];
    const issues = iterativeStepModeIssues(steps, { requireComplete: true });
    assert.deepEqual(
      issues.map((issue) => [issue.code, issue.params.step, issue.params.mode]),
      [
        ['stepIngredientSetCountExact', '2', 'iterative'],
        ['stepIngredientSetCountExact', 'Quench', 'iterative'],
      ]
    );
    assert.match(issues[1].message, /exactly 1 ingredient set in iterative mode/u);
    assert.deepEqual(iterativeStepModeIssues(steps, { requireComplete: false }), []);
  });
});

describe('iterativeNoAllowedActions', () => {
  const codesWith = (actions) =>
    codesAfter(({ recipe }) => {
      step(recipe).actions = actions;
    });

  it('is raised for an empty Only list alone, and not under All or for a list that does not parse', () => {
    assert.deepEqual(codesWith({ mode: 'only', actionIds: [] }), ['iterativeNoAllowedActions']);
    assert.deepEqual(codesWith({ mode: 'all', actionIds: [] }), []);
    assert.deepEqual(codesWith({ mode: 'only', actionIds: 'stoke' }), ['iterativeInvalidEntry']);
  });

  it('is critical, blocks enabling and is addressed to the step that raises it', () => {
    const recipe = multiStepRecipe((r) => {
      r.steps[1].iterative.actions = { mode: 'only', actionIds: [] };
    });
    assert.deepEqual(addressesOf(recipe), ['iterativeNoAllowedActions@1:s-2']);
    const [raised] = evaluateIterativeReadiness(readinessSystem(), [new Recipe(recipe)]);
    assert.deepEqual(
      [raised.severity, raised.blocks, raised.message],
      ['critical', 'enable', "A step allows no actions, so it can't be worked."]
    );
  });
});

describe('iterativeStartOutOfBounds', () => {
  const COUNTERS = [
    { id: 'heat', label: 'Heat', limit: 'perRecipe', min: 2, max: 10 },
    { id: 'temper', label: 'Temper', limit: 'global', min: 0, max: 5 },
    { id: 'slag', label: 'Slag', limit: 'none' },
  ];
  const codesWith = (counterId, instance, counters = COUNTERS) => {
    const library = { ...clone(READINESS_LIBRARY), counters: clone(counters) };
    const recipe = clone(READINESS_RECIPE);
    recipe.iterative.counters = [{ counterId, ...instance }];
    recipe.iterative.step.success = [{ ...HEAT_AT_TEN, counterId }];
    recipe.iterative.step.failure = [{ ...HEAT_AT_TEN, counterId, op: '<=', value: 0 }];
    recipe.iterative.step.hiddenCounterIds = [];
    return evaluateIterativeReadiness({ ...readinessSystem({ library }), iterative: library }, [
      new Recipe(recipe),
    ])
      .filter((issue) => issue.kind === 'recipe')
      .map((issue) => issue.code);
  };
  const RAISED = ['iterativeStartOutOfBounds'];

  it('is raised below and above the counter bound of a per-recipe counter', () => {
    assert.deepEqual(codesWith('heat', { start: 1 }), RAISED);
    assert.deepEqual(codesWith('heat', { start: 11 }), RAISED);
    assert.deepEqual(codesWith('heat', { start: 2 }), []);
    assert.deepEqual(codesWith('heat', { start: 10 }), []);
  });

  it('judges the first of two counters sharing an id', () => {
    const twins = [COUNTERS[0], { id: 'heat', label: 'Heat again', limit: 'none' }];
    assert.ok(codesWith('heat', { start: 1 }, twins).includes(RAISED[0]));
    const reversed = [twins[1], twins[0]];
    assert.ok(!codesWith('heat', { start: 1 }, reversed).includes(RAISED[0]));
  });

  it('prefers the instance bound over the counter bound under perRecipe', () => {
    assert.deepEqual(codesWith('heat', { start: 6, min: 7 }), RAISED);
    assert.deepEqual(codesWith('heat', { start: 12, max: 20 }), []);
  });

  it('judges only a present bound', () => {
    const bare = [{ id: 'heat', label: 'Heat', limit: 'perRecipe' }];
    assert.deepEqual(codesWith('heat', { start: -50, max: 10 }, bare), []);
    assert.deepEqual(codesWith('heat', { start: 50, max: 10 }, bare), RAISED);
  });

  it('ignores a stray instance bound under global, and judges the counter bound', () => {
    assert.deepEqual(codesWith('temper', { start: 9, max: 20 }), RAISED);
    assert.deepEqual(codesWith('temper', { start: 4, max: 1 }), []);
  });

  it('is never raised under none', () => {
    assert.deepEqual(codesWith('slag', { start: 999, min: 0, max: 1 }), []);
  });

  it('is not raised for a formula, a null start or inverted bounds', () => {
    assert.deepEqual(codesWith('heat', { startFormula: '99' }), []);
    assert.deepEqual(codesWith('heat', { start: null }), ['iterativeInvalidNumber']);
    assert.deepEqual(codesWith('heat', { start: 0, min: 8, max: 4 }), ['iterativeBoundsInverted']);
  });

  it('is critical, blocks enabling and refuses the start like iterativeBoundsInverted', () => {
    const recipe = clone(READINESS_RECIPE);
    recipe.iterative.counters[0].start = 25;
    const issues = evaluateIterativeReadiness(readinessSystem(), [new Recipe(recipe)]);
    const raised = issues.find((issue) => issue.code === 'iterativeStartOutOfBounds');
    assert.deepEqual(
      [raised.severity, raised.blocks, raised.nav.view, raised.message],
      ['critical', 'enable', 'recipe-edit', 'A counter starts outside its minimum or maximum.']
    );
    assert.deepEqual(iterativeStartBlockers(issues, recipe), [raised]);
  });
});
