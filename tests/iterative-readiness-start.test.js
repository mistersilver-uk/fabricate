/** Readiness: the start blockers, Action Adjustments, Recipe Values, prerequisites and start rules. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import {
  HEAT_AT_TEN,
  READINESS_LIBRARY,
  READINESS_RECIPE,
  readinessSystem,
  clone,
  codesAfter,
  issuesAfter,
  worldAfter,
  ON_RECIPE,
  onLibrary,
  ON_STOKE,
  assertRaisedOn,
  step,
  componentOption,
  cost,
  prerequisiteStore,
  adjustment,
  startRule,
  useOre,
} from './helpers/iterativeReadinessFixtures.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { ITERATIVE_LIBRARY_VERSION } = await import('../src/systems/normalize/iterativeLibrary.js');
const { iterativeStartRefusal } = await import('../src/systems/iterative/iterativeCraftGate.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');

describe('iterativeStartBlockers', () => {
  const tag = (issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`;

  /** Every issue of a world whose library and recipes each raise one issue of every scope. */
  function world(mode) {
    const library = clone(READINESS_LIBRARY);
    library.counters[0].limit = 'sideways';
    library.actions.push({ id: 'quench', label: 'Quench', check: 'always' });
    const recipe = clone(READINESS_RECIPE);
    step(recipe).actions.mode = mode;
    step(recipe).lockedCounterIds = ['cold'];
    recipe.resultGroups[1].producedWhen = [{ end: 'success' }];
    const other = { ...clone(READINESS_RECIPE), id: 'r-other' };
    other.iterative.counters = [];
    const recipes = [new Recipe(recipe), new Recipe(other)];
    return {
      issues: evaluateIterativeReadiness(readinessSystem({ library }), recipes),
      recipe: recipes[0],
    };
  }

  it('the premise: the world raises counter, action, warning and other-recipe issues', () => {
    const { issues } = world('all');
    assert.deepEqual(issues.map(tag), [
      'iterativeInvalidEntry@counter:heat',
      'iterativeInvalidEntry@action:quench',
      'iterativeUnknownCounter@recipe:r-blade',
      'iterativeSuccessLineOnFailureGroup@recipe:r-blade',
      'iterativeNoCounters@recipe:r-other',
      'iterativeUnknownCounter@recipe:r-other',
    ]);
  });

  it("answers the recipe's own criticals and those on an action or counter it uses", () => {
    const blockers = (mode) => {
      const { issues, recipe } = world(mode);
      return iterativeStartBlockers(issues, recipe).map(tag);
    };
    assert.deepEqual(blockers('only'), [
      'iterativeInvalidEntry@counter:heat',
      'iterativeUnknownCounter@recipe:r-blade',
    ]);
    assert.deepEqual(blockers('all'), [
      'iterativeInvalidEntry@counter:heat',
      'iterativeInvalidEntry@action:quench',
      'iterativeUnknownCounter@recipe:r-blade',
    ]);
  });

  it('ignores a critical counter issue on a counter the recipe does not use', () => {
    const library = clone(READINESS_LIBRARY);
    library.counters.push({ id: 'cold', label: 'Cold', limit: 'sideways' });
    const recipes = [new Recipe(clone(READINESS_RECIPE))];
    const issues = evaluateIterativeReadiness(readinessSystem({ library }), recipes);
    assert.deepEqual(issues.map(tag), ['iterativeInvalidEntry@counter:cold']);
    assert.deepEqual(iterativeStartBlockers(issues, recipes[0]), []);
  });

  it('answers iterativeVersionUnsupported for every recipe', () => {
    const sys = { ...readinessSystem(), iterative: { version: ITERATIVE_LIBRARY_VERSION + 1 } };
    const issues = evaluateIterativeReadiness(sys, [new Recipe(clone(READINESS_RECIPE))]);
    assert.deepEqual(iterativeStartBlockers(issues, clone(READINESS_RECIPE)).map(tag), [
      'iterativeVersionUnsupported@system:null',
    ]);
  });

  it('answers an unreadable session supply policy for every recipe, as a critical system issue', () => {
    const library = { ...clone(READINESS_LIBRARY), sessionSupply: { mode: 'time', unit: 'weeks' } };
    const recipes = [
      new Recipe(clone(READINESS_RECIPE)),
      new Recipe({ ...clone(READINESS_RECIPE), id: 'r-other' }),
    ];
    const issues = evaluateIterativeReadiness(readinessSystem({ library }), recipes);
    assert.deepEqual(issues.map(tag), ['iterativeSessionSupplyInvalid@system:null']);
    assert.equal(issues[0].severity, 'critical');
    assert.equal(issues[0].blocks, undefined, 'a library issue never blocks activation');
    for (const recipe of recipes) {
      assert.deepEqual(iterativeStartBlockers(issues, recipe).map(tag), [
        'iterativeSessionSupplyInvalid@system:null',
      ]);
    }
  });

  it('raises nothing for an absent or readable policy', () => {
    for (const sessionSupply of [undefined, { mode: 'both', every: 2, unit: 'days' }]) {
      const library = { ...clone(READINESS_LIBRARY), sessionSupply };
      const issues = evaluateIterativeReadiness(readinessSystem({ library }), [
        new Recipe(clone(READINESS_RECIPE)),
      ]);
      assert.deepEqual(issues.map(tag), []);
    }
  });
});

describe('Modifiers, Recipe Values, prerequisites and start rules', () => {
  const blockersAfter = (edit) => {
    const { sys, recipe, references } = worldAfter(edit);
    const issues = evaluateIterativeReadiness(sys, [recipe], references);
    return iterativeStartBlockers(issues, recipe, sys).map((issue) => issue.code);
  };
  const severityOf = (edit, code) =>
    issuesAfter(edit).find((issue) => issue.code === code)?.severity;
  const values = (library) => {
    library.recipeValues = [{ id: 'temper', label: 'Temper', defaultValue: 2 }];
  };

  it('raises nothing for a well-formed Modifier, value, step value, prerequisite and start rule', () => {
    const codes = codesAfter(({ library, recipe }) => {
      values(library);
      library.actionAdjustments = [adjustment({ amount: '@recipe.temper' })];
      library.actions[0].prerequisiteIds = ['strong'];
      library.componentRules = [
        { componentId: 'ore', rules: [startRule({ amount: '@recipe.temper' })] },
      ];
      recipe.iterative.prerequisiteIds = ['strong'];
      step(recipe).values = [{ recipeValueId: 'temper', value: 3 }];
      useOre(recipe);
      return { references: prerequisiteStore('strong') };
    });
    assert.deepEqual(codes, []);
  });

  it('judges an action and a recipe prerequisite against the live union, blocking the start', () => {
    const onAction = ({ library }) => {
      library.actions[0].prerequisiteIds = ['strong'];
      return { references: prerequisiteStore('wise') };
    };
    assertRaisedOn(onAction, 'iterativeUnknownPrerequisite', ON_STOKE);
    assert.ok(blockersAfter(onAction).includes('iterativeUnknownPrerequisite'));
    const onRecipe = ({ recipe }) => {
      recipe.iterative.prerequisiteIds = ['strong'];
      return { references: prerequisiteStore('wise') };
    };
    assertRaisedOn(onRecipe, 'iterativeUnknownPrerequisite', ON_RECIPE);
    assert.ok(blockersAfter(onRecipe).includes('iterativeUnknownPrerequisite'));
    const known = ({ recipe }) => {
      recipe.iterative.prerequisiteIds = ['strong'];
      return { references: prerequisiteStore('strong') };
    };
    assert.deepEqual(codesAfter(known), []);
  });

  it('judges no prerequisite when no library store resolves', () => {
    const codes = codesAfter(({ recipe }) => {
      recipe.iterative.prerequisiteIds = ['strong'];
      return { references: { characterLibraries: () => null } };
    });
    assert.deepEqual(codes, []);
  });

  it('refuses the start of a recipe whose action names a prerequisite the world lacks', () => {
    const previous = globalThis.game.fabricate;
    const store = prerequisiteStore('wise').characterLibraries;
    globalThis.game.fabricate = { getCharacterLibrariesStore: () => store };
    try {
      const library = clone(READINESS_LIBRARY);
      library.actions[0].prerequisiteIds = ['strong'];
      const refusal = iterativeStartRefusal(
        readinessSystem({ library }),
        new Recipe(clone(READINESS_RECIPE))
      );
      assert.equal(refusal?.reason, 'iterative-not-ready');
      assert.equal(refusal.detail.code, 'iterativeUnknownPrerequisite');
    } finally {
      globalThis.game.fabricate = previous;
    }
  });

  it('blocks a recipe whose prerequisiteIds is present and not a list', () => {
    const edit = ({ recipe }) => {
      recipe.iterative.prerequisiteIds = 'strong';
    };
    assertRaisedOn(edit, 'iterativeInvalidEntry', ON_RECIPE);
    assert.ok(blockersAfter(edit).includes('iterativeInvalidEntry'));
  });

  it('refuses every new start for an unreadable Modifier or Recipe Value, on its own row', () => {
    const modifier = ({ library }) => {
      library.actionAdjustments = [adjustment({ from: { kind: 'tool' } })];
    };
    assertRaisedOn(modifier, 'iterativeInvalidAdjustment', onLibrary('actionAdjustment', 'thrift'));
    assert.deepEqual(blockersAfter(modifier), ['iterativeInvalidAdjustment']);
    const whileRule = ({ library }) => {
      library.actionAdjustments = [
        adjustment({ when: { combine: 'all', rules: [{ source: 'x' }] } }),
      ];
    };
    assert.deepEqual(blockersAfter(whileRule), ['iterativeInvalidAdjustment']);
    const value = ({ library }) => {
      library.recipeValues = [{ id: 'temper', label: ' ', defaultValue: 2 }];
    };
    assertRaisedOn(value, 'iterativeInvalidRecipeValue', onLibrary('recipeValue', 'temper'));
    assert.deepEqual(blockersAfter(value), ['iterativeInvalidRecipeValue']);
    const row = issuesAfter(value).find((issue) => issue.entityKind === 'recipeValue');
    assert.equal(row.blocks, undefined, 'never blocks the system itself');
  });

  it('warns, and blocks nothing, for a Modifier that matches nothing', () => {
    const cases = [
      adjustment({ counterId: 'cold' }),
      adjustment({ from: { kind: 'action', actionId: 'quench' } }),
      adjustment({ from: { kind: 'category', category: 'smithing' } }),
      adjustment({ target: 'reduction' }),
      adjustment({ when: { combine: 'all', rules: [{ ...HEAT_AT_TEN, counterId: 'cold' }] } }),
    ];
    for (const entry of cases) {
      const edit = ({ library }) => {
        library.actionAdjustments = [entry];
      };
      const label = JSON.stringify(entry);
      assert.equal(severityOf(edit, 'iterativeAdjustmentMatchesNothing'), 'warning', label);
      assert.deepEqual(blockersAfter(edit), [], label);
    }
    const reaches = ({ library }) => {
      library.actions[0].categories = ['smithing'];
      library.actionAdjustments = [
        adjustment({ from: { kind: 'category', category: 'smithing' } }),
        adjustment({ id: 'stoked', counterId: null, target: 'increase', op: 'multiply' }),
      ];
    };
    assert.deepEqual(codesAfter(reaches), []);
  });

  it('judges a category Modifier by the case- and space-insensitive match', () => {
    const against =
      (category, held, extra = {}) =>
      ({ library }) => {
        library.actions[0].categories = held;
        library.actionAdjustments = [
          adjustment({ from: { kind: 'category', category }, ...extra }),
        ];
      };
    const warns = (edit) => codesAfter(edit).includes('iterativeAdjustmentMatchesNothing');
    assert.equal(warns(against('Smithing', ['smithing'])), false);
    assert.equal(warns(against('Smithing', [' Smithing '])), false);
    assert.equal(warns(against('Smithing', ['Smith'])), true);
    assert.equal(warns(against('Smithing', ['smith ing'])), true);
    assert.equal(warns(against('Smithing', ['smithing'], { counterId: 'cold' })), true);
    assert.equal(warns(against('Smithing', ['smithing'], { target: 'reduction' })), true);
  });

  it('blocks a start only for a critical Modifier its steps can reach, or one kept as authored', () => {
    const onOther =
      (allowOther) =>
      ({ library, recipe }) => {
        library.actions.push({
          id: 'other',
          label: 'Other',
          check: 'none',
          costs: [],
          effects: [],
        });
        library.actionAdjustments = [
          adjustment({
            from: { kind: 'action', actionId: 'other' },
            target: 'increase',
            op: 'add',
            counterId: null,
            amount: '@counter.ghost',
          }),
        ];
        if (allowOther) step(recipe).actions = { mode: 'only', actionIds: ['stoke', 'other'] };
      };
    assertRaisedOn(
      onOther(false),
      'iterativeUnknownCounter',
      onLibrary('actionAdjustment', 'thrift')
    );
    assert.deepEqual(blockersAfter(onOther(false)), [], 'a recipe only allowing stoke is not held');
    assert.ok(blockersAfter(onOther(true)).includes('iterativeUnknownCounter'));
    const reachesAll = ({ library, recipe }) => {
      onOther(false)({ library, recipe });
      step(recipe).actions = { mode: 'all' };
    };
    assert.ok(blockersAfter(reachesAll).includes('iterativeUnknownCounter'));
    const keptOnOther = ({ library, recipe }) => {
      onOther(false)({ library, recipe });
      library.actionAdjustments[0].op = 'divide';
    };
    assert.deepEqual(blockersAfter(keptOnOther), ['iterativeInvalidAdjustment']);
  });

  it('warns for a Modifier whose counter the library lacks, though a cost still names it', () => {
    const edit = ({ library }) => {
      library.counters = library.counters.filter((counter) => counter.id !== 'heat');
      library.actionAdjustments = [adjustment({ counterId: 'heat' })];
    };
    assert.equal(severityOf(edit, 'iterativeAdjustmentMatchesNothing'), 'warning');
    assert.deepEqual(
      issuesAfter(edit)
        .filter((issue) => issue.entityKind === 'actionAdjustment')
        .map((issue) => issue.code),
      ['iterativeAdjustmentMatchesNothing']
    );
  });

  it('judges a cost Modifier under the cost profile, so reading @check is invalid', () => {
    const edit = ({ library }) => {
      library.actionAdjustments = [adjustment({ amount: '@check.value' })];
    };
    assertRaisedOn(edit, 'iterativeInvalidExpression', onLibrary('actionAdjustment', 'thrift'));
    assert.ok(blockersAfter(edit).includes('iterativeInvalidExpression'));
    const effectSide = ({ library }) => {
      library.actionAdjustments = [
        adjustment({ target: 'increase', op: 'add', counterId: null, amount: '@check.value' }),
      ];
    };
    assert.deepEqual(codesAfter(effectSide), []);
  });

  it('raises a critical iterativeUnknownRecipeValue for each amount reading a missing value', () => {
    assertRaisedOn(
      ({ library }) => {
        cost(library).amount = '@recipe.temper';
      },
      'iterativeUnknownRecipeValue',
      ON_STOKE
    );
    assertRaisedOn(
      ({ recipe }) => {
        recipe.iterative.counters[0].startFormula = '@recipe.temper';
      },
      'iterativeUnknownRecipeValue',
      ON_RECIPE
    );
    assertRaisedOn(
      ({ library }) => {
        library.actionAdjustments = [adjustment({ amount: '@recipe.temper' })];
      },
      'iterativeUnknownRecipeValue',
      onLibrary('actionAdjustment', 'thrift')
    );
    assertRaisedOn(
      ({ library, recipe }) => {
        library.componentRules = [
          { componentId: 'ore', rules: [startRule({ amount: '@recipe.temper' })] },
        ];
        useOre(recipe);
      },
      'iterativeUnknownRecipeValue',
      ON_RECIPE
    );
  });

  it('warns, and blocks nothing, for a step value naming no Recipe Value', () => {
    const edit = ({ recipe }) => {
      step(recipe).values = [{ recipeValueId: 'temper', value: 2 }];
    };
    assert.equal(severityOf(edit, 'iterativeStepValueUnused'), 'warning');
    assert.deepEqual(blockersAfter(edit), []);
    const unreadable = ({ library, recipe }) => {
      values(library);
      step(recipe).values = [{ recipeValueId: 'temper', value: 'hot' }];
    };
    assertRaisedOn(unreadable, 'iterativeInvalidNumber', ON_RECIPE);
  });

  it('raises iterativeInvalidStartRule on a recipe whose option override is not a list', () => {
    const edit = ({ recipe }) => {
      useOre(recipe, { startingCounterRules: { warm: 1 } });
    };
    assertRaisedOn(edit, 'iterativeInvalidStartRule', ON_RECIPE);
    assert.ok(blockersAfter(edit).includes('iterativeInvalidStartRule'));
  });

  it('raises iterativeInvalidStartRule on the library row for component rules that are not a list', () => {
    const edit = ({ library, recipe }) => {
      library.componentRules = [{ componentId: 'ore', rules: 'warm' }];
      useOre(recipe);
    };
    assertRaisedOn(edit, 'iterativeInvalidStartRule', onLibrary('componentRule', 'ore'));
    assertRaisedOn(edit, 'iterativeInvalidStartRule', ON_RECIPE);
    const unused = ({ library }) => {
      library.componentRules = [{ componentId: 'ore', rules: 'warm' }];
    };
    assert.deepEqual(
      issuesAfter(unused).map((issue) => `${issue.code}@${issue.entityKind}`),
      ['iterativeInvalidStartRule@componentRule'],
      'a recipe using no ore raises nothing, and the library row blocks no start'
    );
    assert.deepEqual(blockersAfter(unused), []);
  });

  it('warns, and blocks nothing, for a start rule naming a counter the library lacks', () => {
    const edit = ({ library, recipe }) => {
      library.componentRules = [{ componentId: 'ore', rules: [startRule({ counterId: 'cold' })] }];
      useOre(recipe);
    };
    assertRaisedOn(edit, 'iterativeUnknownCounter', ON_RECIPE);
    assert.equal(severityOf(edit, 'iterativeUnknownCounter'), 'warning');
    assert.equal(
      issuesAfter(edit).find((issue) => issue.code === 'iterativeUnknownCounter').blocks,
      undefined
    );
    assert.deepEqual(blockersAfter(edit), []);
    const alsoInstance = ({ library, recipe }) => {
      edit({ library, recipe });
      recipe.iterative.counters.push({ counterId: 'ghost', start: 0 });
    };
    assert.equal(
      severityOf(alsoInstance, 'iterativeUnknownCounter'),
      'critical',
      'a blocking entry of the same code is not hidden by the warning'
    );
  });

  it('names the start-rule library row by its component, falling back to the id', () => {
    const rowName = (references) =>
      issuesAfter(({ library }) => {
        library.componentRules = [{ componentId: 'ore', rules: 'warm' }];
        return { references };
      }).find((issue) => issue.entityKind === 'componentRule')?.entityName;
    assert.equal(rowName({ components: [{ id: 'ore', name: 'Iron ore' }] }), 'Iron ore');
    assert.equal(rowName({ components: [{ id: 'ore', name: ' ' }] }), 'ore');
    assert.equal(rowName({ components: [{ id: 'coal', name: 'Coal' }] }), 'ore');
    assert.equal(rowName({ components: [] }), 'ore');
  });

  it('judges the override over the component rules, and an alternative by its component', () => {
    const override = ({ library, recipe }) => {
      library.componentRules = [{ componentId: 'ore', rules: [startRule({ counterId: 'cold' })] }];
      useOre(recipe, { startingCounterRules: [] });
    };
    assert.deepEqual(codesAfter(override), [], 'an empty override uses none of the rules');
    const alternative = ({ library, recipe }) => {
      library.componentRules = [{ componentId: 'coal', rules: [startRule({ counterId: 'cold' })] }];
      useOre(recipe, { alternatives: [componentOption('coal', 'alt')] });
    };
    assertRaisedOn(alternative, 'iterativeUnknownCounter', ON_RECIPE);
  });

  it('judges a tracked rule amount as a start formula, and skips an untracked one', () => {
    const tracked = ({ library, recipe }) => {
      library.componentRules = [
        { componentId: 'ore', rules: [startRule({ amount: '@counter.heat' })] },
      ];
      useOre(recipe);
    };
    assertRaisedOn(tracked, 'iterativeInvalidExpression', ON_RECIPE);
    const untracked = ({ library, recipe }) => {
      library.counters.push({ id: 'soot', label: 'Soot', limit: 'none' });
      library.componentRules = [
        { componentId: 'ore', rules: [startRule({ counterId: 'soot', amount: '@counter.heat' })] },
      ];
      useOre(recipe);
    };
    assert.deepEqual(
      codesAfter(untracked),
      [],
      'a rule on a counter the recipe lacks draws nothing'
    );
  });
});
