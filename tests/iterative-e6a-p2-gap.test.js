/**
 * E6a P2 (#3018) gap tests: Recipe Value roots, prerequisite readiness, Modifier matching,
 * start-rule readiness, the Modifier start-blocker predicate, the library-entity group table and
 * the `others` uses and delete counts.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { evaluateIterativeExpression } from '../src/systems/iterative/expression.js';
import { buildStepTerms, expressionRoots } from '../src/systems/iterative/stepTerms.js';
import { confirmActionDelete } from '../src/ui/svelte/apps/manager/iterative/iterativeDeleteConfirm.js';
import {
  actionUses,
  counterUses,
  recipeValueUses,
  usageCounts,
} from '../src/ui/svelte/apps/manager/iterative/iterativeLibraryModel.js';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { createReadinessWorld } from './helpers/iterativeReadinessWorld.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');
const { startRuleLibraryRows } = await import('../src/systems/iterative/startRuleReadiness.js');
const { overviewIssueGroup } =
  await import('../src/ui/svelte/apps/manager/systemOverviewDeepLinks.js');

describe('Recipe Value roots: the step value, the default and a non-finite default', () => {
  const system = (defaultValue) => ({
    counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
    actions: [],
    recipeValues: [{ id: 'temper', label: 'Temper', defaultValue }],
  });
  const recipe = (values) => ({
    iterative: { counters: [{ counterId: 'heat', start: 0 }] },
    steps: [{ name: 'Rough', iterative: { values } }],
  });
  const rootsOf = (defaultValue, values) =>
    expressionRoots(buildStepTerms(system(defaultValue), recipe(values), 0), {
      counters: new Map([['heat', 0]]),
      sessionCount: 1,
      checkValue: null,
    });
  const read = (roots, text = '@recipe.temper') =>
    evaluateIterativeExpression(text, { profile: 'effect', roots, rollData: {}, rollDie: () => 1 });

  it('reads a step value of 0 over a non-zero default', () => {
    const roots = rootsOf(2, [{ recipeValueId: 'temper', value: 0 }]);
    assert.equal(roots.recipe.get('temper'), 0);
    assert.equal(read(roots, '@recipe.temper + 1').value, 1);
  });

  it('reads an unreadable step value as unresolved, never as the default', () => {
    for (const bad of [NaN, Infinity, null, 'hot']) {
      const roots = rootsOf(2, [{ recipeValueId: 'temper', value: bad }]);
      assert.deepEqual(read(roots), { ok: false, reason: 'unresolved-path' }, String(bad));
    }
  });

  it('reads a negative step value over the default', () => {
    assert.equal(rootsOf(2, [{ recipeValueId: 'temper', value: -3 }]).recipe.get('temper'), -3);
  });

  it('reads NaN, Infinity, a numeric string and a missing default as unresolved, never a number', () => {
    for (const bad of [NaN, Infinity, '3', undefined]) {
      assert.deepEqual(
        read(rootsOf(bad, [])),
        { ok: false, reason: 'unresolved-path' },
        String(bad)
      );
    }
  });

  it('reads unresolved, not a throw, when the roots carry no recipe map, in every profile', () => {
    for (const profile of ['cost', 'start', 'effect', 'actionAdjustment']) {
      const result = evaluateIterativeExpression('@recipe.temper', {
        profile,
        roots: { counters: new Map(), min: new Map(), max: new Map(), target: new Map() },
        rollData: { recipe: { temper: 9 } },
        rollDie: () => 1,
      });
      assert.deepEqual(result, { ok: false, reason: 'unresolved-path' }, profile);
    }
  });
});

const LIBRARY = {
  counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
  actions: [
    {
      id: 'stoke',
      label: 'Stoke',
      check: 'roll',
      availability: { rules: [{ source: 'sessionCount', op: '<', value: 5 }] },
      costs: [{ id: 'fuel', counterId: 'heat', amount: '1' }],
      effects: [
        {
          id: 'warm',
          when: {
            checkOutcomeIds: ['hit'],
            rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
          },
          target: { kind: 'counter', counterId: 'heat' },
          op: 'add',
          amount: '1d4',
        },
      ],
    },
  ],
};
const RECIPE = {
  id: 'r-blade',
  name: 'Blade',
  craftingSystemId: 'sys-it',
  iterative: {
    counters: [{ counterId: 'heat', start: 2, target: 12 }],
    step: {
      actions: { mode: 'only', actionIds: ['stoke'] },
      hiddenCounterIds: ['heat'],
      success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
      failure: [{ source: 'previousAction', actionIds: ['stoke'] }],
    },
  },
  ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
  resultGroups: [
    { id: 'g-blade', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] },
    {
      id: 'g-slag',
      name: 'Slag',
      role: 'failure',
      results: [],
      producedWhen: [{ end: 'failure' }],
    },
  ],
};

function issuesAfter(edit = () => {}) {
  const world = createReadinessWorld({
    library: LIBRARY,
    recipe: RECIPE,
    system: (library) => ({
      id: 'sys-it',
      name: 'Forge',
      resolutionMode: 'iterative',
      features: { multiStepRecipes: true },
      craftingCheck: {
        routed: {
          type: 'fixed',
          rollFormula: '1d20',
          fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true }],
        },
      },
      iterative: normalizeIterativeLibrary(library),
    }),
    acceptsReferences: true,
  })(edit);
  const { recipe, system: sys, references } = world;
  return { issues: evaluateIterativeReadiness(sys, [new Recipe(recipe)], references), recipe, sys };
}
const codesAfter = (edit) => issuesAfter(edit).issues.map((issue) => issue.code);
const blockersAfter = (edit, recipeId = 'r-blade') => {
  const { issues, recipe, sys } = issuesAfter(edit);
  return iterativeStartBlockers(issues, new Recipe({ ...recipe, id: recipeId }), sys).map(
    (issue) => issue.code
  );
};

const store = (seeded, ...ids) => ({
  characterLibraries: {
    isSeeded: () => seeded,
    listCharacterPrerequisites: () => ids.map((id) => ({ id, name: id })),
  },
});
const adjustment = (extra = {}) => ({
  id: 'thrift',
  name: 'Thrift',
  op: 'subtract',
  target: 'cost',
  counterId: 'heat',
  from: { kind: 'action', actionId: 'stoke' },
  amount: '1',
  ...extra,
});
const startRule = (extra = {}) => ({
  id: 'warm',
  counterId: 'heat',
  op: 'add',
  amount: '1',
  ...extra,
});
const useOre = (recipe, extra = {}) => {
  recipe.ingredientSets[0].ingredientGroups = [
    {
      id: 'g-ore',
      options: [
        { id: 'part', quantity: 1, match: { type: 'component', componentId: 'ore' }, ...extra },
      ],
    },
  ];
};
const withAdjustments =
  (...entries) =>
  ({ library }) => {
    library.actionAdjustments = entries;
  };

describe('prerequisite readiness: the empty union is a basis, a missing store is not', () => {
  const needs =
    (...ids) =>
    ({ library }) => {
      library.actions[0].prerequisiteIds = ids;
    };

  it('raises iterativeUnknownPrerequisite against a seeded world library holding none', () => {
    const edit = (context) => {
      needs('strong')(context);
      return { references: store(true) };
    };
    assert.ok(codesAfter(edit).includes('iterativeUnknownPrerequisite'));
  });

  it('ignores the world list of an unseeded store, so its ids read as unknown', () => {
    const edit = (context) => {
      needs('strong')(context);
      return { references: store(false, 'strong') };
    };
    assert.ok(codesAfter(edit).includes('iterativeUnknownPrerequisite'));
  });

  it('raises when any one of several ids is unknown, and not when all are known', () => {
    const some = (context) => {
      needs('wise', 'strong')(context);
      return { references: store(true, 'wise') };
    };
    assert.ok(codesAfter(some).includes('iterativeUnknownPrerequisite'));
    const all = (context) => {
      needs('wise', 'strong')(context);
      return { references: store(true, 'wise', 'strong') };
    };
    assert.deepEqual(codesAfter(all), []);
  });

  it('judges no action prerequisite when no store resolves', () => {
    const edit = (context) => {
      needs('strong')(context);
      return { references: { characterLibraries: () => null } };
    };
    assert.deepEqual(codesAfter(edit), []);
  });

  it('reads no store at all when nothing names a prerequisite', () => {
    let reads = 0;
    codesAfter(() => ({
      references: {
        characterLibraries: () => {
          reads += 1;
          return null;
        },
      },
    }));
    assert.equal(reads, 0);
  });
});

describe('a Modifier that matches nothing: every from kind, a null counter, a While rule', () => {
  const warns = (edit) => codesAfter(edit).includes('iterativeAdjustmentMatchesNothing');
  const all = { kind: 'all' };

  it('matches by from.kind all, on any counter an action prices', () => {
    assert.equal(warns(withAdjustments(adjustment({ from: all }))), false);
    assert.equal(warns(withAdjustments(adjustment({ from: all, counterId: null }))), false);
    assert.equal(warns(withAdjustments(adjustment({ from: all, counterId: 'cold' }))), true);
  });

  it('warns for a reduction when no action holds a subtract effect, whatever the counter', () => {
    const reduction = (counterId) =>
      withAdjustments(adjustment({ from: all, target: 'reduction', counterId }));
    assert.equal(warns(reduction(null)), true);
    assert.equal(warns(reduction('heat')), true);
  });

  it('warns for an increase when the only effect on the counter is a set', () => {
    const edit = (context) => {
      context.library.actions[0].effects[0].op = 'set';
      withAdjustments(adjustment({ target: 'increase', op: 'add' }))(context);
    };
    assert.equal(warns(edit), true);
  });

  it('warns for a null-counter cost Modifier when the action prices nothing', () => {
    const edit = (context) => {
      context.library.actions[0].costs = [];
      withAdjustments(adjustment({ counterId: null }))(context);
    };
    assert.equal(warns(edit), true);
  });

  it('judges a previousAction While rule against the library actions', () => {
    const after = (actionId) =>
      withAdjustments(
        adjustment({
          when: { combine: 'all', rules: [{ source: 'previousAction', actionIds: [actionId] }] },
        })
      );
    assert.equal(warns(after('quench')), true);
    assert.equal(warns(after('stoke')), false);
  });
});

describe('the Modifier start-blocker predicate', () => {
  it('blocks a recipe allowing the matched action for an amount reading a missing counter', () => {
    const edit = withAdjustments(adjustment({ amount: '@counter.cold' }));
    const { issues } = issuesAfter(edit);
    assert.ok(
      issues.some(
        (issue) =>
          issue.code === 'iterativeUnknownCounter' && issue.entityKind === 'actionAdjustment'
      )
    );
    assert.ok(blockersAfter(edit).includes('iterativeUnknownCounter'));
    assert.ok(blockersAfter(edit, 'r-other').includes('iterativeUnknownCounter'));
  });

  it('blocks a recipe allowing the matched action for an amount reading a missing Recipe Value', () => {
    const edit = withAdjustments(adjustment({ amount: '@recipe.temper' }));
    assert.ok(blockersAfter(edit, 'r-other').includes('iterativeUnknownRecipeValue'));
  });

  it('judges the amount under its profile: dice and an empty amount are invalid, and block', () => {
    for (const extra of [
      { amount: '1d4' },
      { amount: '' },
      { target: 'increase', op: 'add', counterId: null, amount: '1d4' },
    ]) {
      const edit = withAdjustments(adjustment(extra));
      assert.ok(codesAfter(edit).includes('iterativeInvalidExpression'), JSON.stringify(extra));
      assert.ok(blockersAfter(edit).includes('iterativeInvalidExpression'), JSON.stringify(extra));
    }
  });
});

describe('start-rule readiness: the override beats the component rules', () => {
  it('raises nothing for a component option whose component has no rules entry', () => {
    assert.deepEqual(
      codesAfter(({ recipe }) => useOre(recipe)),
      []
    );
  });

  it('uses a non-empty override in place of the component rules, in both directions', () => {
    const overridden = ({ library, recipe }) => {
      library.componentRules = [{ componentId: 'ore', rules: [startRule({ counterId: 'cold' })] }];
      useOre(recipe, { startingCounterRules: [startRule({ id: 'ok' })] });
    };
    assert.deepEqual(codesAfter(overridden), []);
    const bad = ({ library, recipe }) => {
      library.componentRules = [{ componentId: 'ore', rules: [startRule()] }];
      useOre(recipe, { startingCounterRules: [startRule({ id: 'bad', counterId: 'cold' })] });
    };
    assert.ok(codesAfter(bad).includes('iterativeUnknownCounter'));
  });

  it('lists the unreadable entries and skips a null one', () => {
    const rows = startRuleLibraryRows({ componentRules: [null, { componentId: 'a', rules: 'x' }] });
    assert.deepEqual(
      rows.map((row) => row.record.id),
      ['a']
    );
  });
});

describe('overviewIssueGroup reads own table keys only', () => {
  it('never maps a prototype key to a group', () => {
    for (const entityKind of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      assert.equal(overviewIssueGroup({ kind: 'system', entityKind }), 'system', entityKind);
    }
  });
});

describe('Modifier, start-rule and Recipe Value uses: dedupe, bad records, labels, totals', () => {
  const base = { actions: [], counters: [{ id: 'heat' }] };

  it('lists a component once for two rules and a Modifier once for three reasons', () => {
    const library = {
      ...base,
      actionAdjustments: [
        adjustment({
          counterId: 'heat',
          amount: '@counter.heat',
          when: {
            combine: 'all',
            rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 1 }],
          },
        }),
      ],
      componentRules: [
        {
          componentId: 'ore',
          rules: [startRule({ id: 'a' }), startRule({ id: 'b', amount: '@target.heat' })],
        },
        { componentId: 'coal', rules: [startRule({ id: 'c', counterId: 'cold' })] },
      ],
    };
    const { others } = counterUses(library, [], 'heat');
    assert.deepEqual(
      others.map((use) => [use.kind, use.id]),
      [
        ['actionAdjustment', 'thrift'],
        ['startRule', 'ore'],
      ]
    );
  });

  it('treats a null-counter Modifier as no counter’s use, and survives garbage records', () => {
    const library = {
      ...base,
      actionAdjustments: [null, 'x', 5, adjustment({ counterId: null })],
      componentRules: [null, { componentId: 'a' }, { componentId: 'b', rules: 'x' }],
    };
    assert.deepEqual(counterUses(library, [], 'heat').others, []);
    assert.deepEqual(
      actionUses(library, [], 'stoke').others.map((use) => use.id),
      ['thrift']
    );
  });

  it('labels a start-rule use by the component id when it has no name, and counts absent others as 0', () => {
    const library = { ...base, componentRules: [{ componentId: 'ore', rules: [startRule()] }] };
    assert.deepEqual(counterUses(library, [], 'heat', [{ id: 'ore', name: '  ' }]).others, [
      { kind: 'startRule', id: 'ore', label: 'ore' },
    ]);
    assert.equal(usageCounts({ actions: [], steps: [] }).others, 0);
  });

  it('names a Recipe Value read by a cost and an effect costEffect, and by an effect alone effect', () => {
    const library = {
      actions: [
        {
          id: 'both',
          label: 'Both',
          costs: [{ counterId: 'heat', amount: '@recipe.t' }],
          effects: [{ amount: '@recipe.t' }],
        },
        { id: 'fx', label: 'Fx', costs: [], effects: [{ amount: '@recipe.t' }] },
        {
          id: 'other',
          label: 'Other',
          costs: [{ counterId: 'heat', amount: '@recipe.u' }],
          effects: [],
        },
      ],
    };
    assert.deepEqual(
      recipeValueUses(library, [], 't').actions.map((use) => [use.id, use.kind]),
      [
        ['both', 'costEffect'],
        ['fx', 'effect'],
      ]
    );
  });

  it('counts a Modifier that only names an action in a Crafting Action delete confirmation', async () => {
    let content = '';
    const confirmed = await confirmActionDelete({
      confirmDialog: async (options) => {
        content = options.content;
        return true;
      },
      text: (_key, fallback) => fallback,
      action: { id: 'stoke', label: 'Stoke' },
      uses: {
        actions: [],
        steps: [],
        overrides: [],
        others: [{ kind: 'actionAdjustment', id: 'thrift', label: 'Thrift' }],
      },
    });
    assert.equal(confirmed, true);
    assert.ok(content.includes('Stoke is named in 1 place:'), content);
    assert.ok(content.includes('<li>Thrift · adjustment</li>'), content);
    assert.ok(!content.includes('No recipe step or rule names'), content);
  });
});
