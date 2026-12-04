/** The readiness of the system's Circumstances (`resolution-modes` § Iterative Validation, issue 3017). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { createReadinessWorld } from './helpers/iterativeReadinessWorld.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');
const { exactRollSpan } = await import('../src/systems/iterative/circumstanceReadiness.js');
const { iterativeTermsSubset } = await import('../src/systems/iterative/iterativeTerms.js');
const { overviewIssueGroup } =
  await import('../src/ui/svelte/apps/manager/systemOverviewDeepLinks.js');

const HEAT_AT_TEN = { source: 'counter', counterId: 'heat', op: '>=', value: 10 };
const GOOD_ONLY = { source: 'circumstance', op: 'in', circumstanceIds: ['good'] };

/** Normal 1–60, Good 61–90 with a rolled follower, Poor 91 and up, on a d100. */
const CIRCUMSTANCES = {
  enabled: true,
  startId: 'normal',
  roll: '1d100',
  list: [
    { id: 'normal', label: 'Normal', range: { min: 1, max: 60 } },
    {
      id: 'good',
      label: 'Good',
      range: { min: 61, max: 90 },
      next: { circumstanceId: 'poor', always: false, roll: '1d6', range: { min: 1, max: 2 } },
      checkBonus: 2,
    },
    { id: 'poor', label: 'Poor', range: { min: 91, max: null }, checkBonus: -1 },
  ],
};

const LIBRARY = {
  counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
  actions: [
    {
      id: 'stoke',
      label: 'Stoke',
      availability: { rules: [GOOD_ONLY] },
      effects: [
        {
          id: 'warm',
          when: { rules: [HEAT_AT_TEN] },
          target: { kind: 'counter', counterId: 'heat' },
          op: 'add',
          amount: '1',
        },
      ],
    },
  ],
  circumstances: CIRCUMSTANCES,
};

const stepConfig = (extra = {}) => ({
  actions: { mode: 'only', actionIds: ['stoke'] },
  success: [HEAT_AT_TEN],
  failure: [GOOD_ONLY],
  ...extra,
});

/** A two-step recipe that raises nothing against `LIBRARY`; step 2 allows Normal and Good. */
const RECIPE = {
  id: 'r-blade',
  name: 'Blade',
  craftingSystemId: 'sys-it',
  iterative: { counters: [{ counterId: 'heat', start: 2 }] },
  steps: [
    { id: 's-1', name: 'Heat', ingredientSets: [{ id: 'a' }], iterative: stepConfig() },
    {
      id: 's-2',
      name: 'Shape',
      ingredientSets: [{ id: 'b' }],
      iterative: stepConfig({
        circumstances: { mode: 'only', circumstanceIds: ['normal', 'good'] },
      }),
      resultGroups: [{ id: 'g', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] }],
    },
  ],
};

const clone = (value) => JSON.parse(JSON.stringify(value));
const tag = (issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`;
const block = (library) => library.circumstances;
const listed = (library, id) => block(library).list.find((entry) => entry.id === id);
const laterStep = (recipe) => recipe.steps[1].iterative;

function issuesAfter(edit = () => {}) {
  const world = createReadinessWorld({
    library: LIBRARY,
    recipe: RECIPE,
    system: (library) => ({
      id: 'sys-it',
      name: 'Forge',
      resolutionMode: 'iterative',
      features: { multiStepRecipes: true },
      craftingCheck: { routed: { type: 'fixed', rollFormula: '1d20', fixedOutcomes: [] } },
      iterative: normalizeIterativeLibrary(library),
    }),
  })(edit);
  const recipes = [new Recipe(world.recipe)];
  return {
    issues: evaluateIterativeReadiness(world.system, recipes),
    recipe: recipes[0],
    system: world.system,
  };
}

const tagsAfter = (edit = () => {}) => issuesAfter(edit).issues.map(tag);

/** Removes every rule and step list that names a circumstance. */
function withoutReferences({ library, recipe }) {
  library.actions[0].availability.rules = [];
  for (const step of recipe.steps) step.iterative.failure = [];
  delete laterStep(recipe).circumstances;
}

/** Each code, the edit raising it, the record it is raised on and its severity. */
const FIRES = [
  [
    'iterativeCircumstancesInvalid',
    'circumstance:null',
    'critical',
    ({ library }) => {
      library.circumstances = { enabled: true, list: 'normal' };
    },
  ],
  [
    'iterativeCircumstancesInvalid',
    'circumstance:good',
    'critical',
    ({ library }) => {
      listed(library, 'good').checkBonus = '2';
    },
  ],
  [
    'iterativeCircumstancesEmpty',
    'circumstance:null',
    'critical',
    ({ library }) => {
      block(library).list = [];
    },
  ],
  [
    'iterativeCircumstanceStartMissing',
    'circumstance:null',
    'critical',
    ({ library }) => {
      block(library).startId = 'fair';
    },
  ],
  [
    'iterativeCircumstanceUnnamed',
    'circumstance:good',
    'critical',
    ({ library }) => {
      listed(library, 'good').label = '  ';
    },
  ],
  [
    'iterativeCircumstanceNameRepeated',
    'circumstance:poor',
    'critical',
    ({ library }) => {
      listed(library, 'poor').label = ' NORMAL ';
    },
  ],
  [
    'iterativeCircumstanceRollInvalid',
    'circumstance:null',
    'critical',
    ({ library }) => {
      block(library).roll = '@check.value';
    },
  ],
  [
    'iterativeCircumstanceRollInvalid',
    'circumstance:null',
    'critical',
    ({ library }) => {
      block(library).roll = '1d1x';
    },
  ],
  [
    'iterativeCircumstanceRollInvalid',
    'circumstance:good',
    'critical',
    ({ library }) => {
      listed(library, 'good').next.roll = '1d6 +';
    },
  ],
  [
    'iterativeCircumstanceRangeInverted',
    'circumstance:good',
    'critical',
    ({ library }) => {
      listed(library, 'good').range = { min: 90, max: 61 };
    },
  ],
  [
    'iterativeCircumstanceRangeInverted',
    'circumstance:good',
    'critical',
    ({ library }) => {
      listed(library, 'good').next.range = { min: 5, max: 2 };
    },
  ],
  [
    'iterativeCircumstanceRangesOverlap',
    'circumstance:good',
    'critical',
    ({ library }) => {
      listed(library, 'good').range = { min: 60, max: 90 };
    },
  ],
  [
    'iterativeCircumstanceFollowerMissing',
    'circumstance:good',
    'critical',
    ({ library }) => {
      listed(library, 'good').next.circumstanceId = 'fair';
    },
  ],
  [
    'iterativeCircumstanceRollGaps',
    'circumstance:null',
    'warning',
    ({ library }) => {
      listed(library, 'good').range = { min: 62, max: 90 };
    },
  ],
  [
    'iterativeCircumstanceUnreachable',
    'circumstance:poor',
    'warning',
    ({ library }) => {
      block(library).roll = '1d90';
    },
  ],
  [
    'iterativeCircumstanceNeverChanges',
    'circumstance:null',
    'warning',
    ({ library }) => {
      block(library).list = block(library).list.map(({ id, label }) => ({ id, label }));
    },
  ],
  [
    'iterativeUnknownCircumstance',
    'action:stoke',
    'critical',
    ({ library }) => {
      library.actions[0].availability.rules = [{ ...GOOD_ONLY, circumstanceIds: ['fair'] }];
    },
  ],
  [
    'iterativeUnknownCircumstance',
    'recipe:r-blade',
    'critical',
    ({ recipe }) => {
      laterStep(recipe).circumstances.circumstanceIds = ['good', 'fair'];
    },
  ],
  [
    'iterativeUnknownCircumstance',
    'recipe:r-blade',
    'critical',
    ({ recipe }) => {
      recipe.steps[1].resultGroups[0].producedWhen[0].rules = [
        { ...GOOD_ONLY, op: 'notIn', circumstanceIds: ['fair'] },
      ];
    },
  ],
  [
    'iterativeStepNoCircumstance',
    'recipe:r-blade',
    'critical',
    ({ recipe }) => {
      laterStep(recipe).circumstances = { mode: 'only', circumstanceIds: [] };
    },
  ],
  [
    'iterativeCircumstanceRuleWhileOff',
    'action:stoke',
    'warning',
    ({ library }) => {
      block(library).enabled = false;
    },
  ],
  [
    'iterativeCircumstanceRuleWhileOff',
    'recipe:r-blade',
    'warning',
    ({ library }) => {
      block(library).enabled = false;
      library.actions[0].availability.rules = [];
    },
  ],
];

describe('each circumstance code fires on its minimal input, on its record', () => {
  it('the corrected twin raises nothing', () => {
    assert.deepEqual(tagsAfter(), []);
  });

  for (const [code, record, severity, edit] of FIRES) {
    it(`${code} on ${record}, ${severity}`, () => {
      const { issues } = issuesAfter(edit);
      const raised = issues.find((issue) => tag(issue) === `${code}@${record}`);
      assert.ok(raised, issues.map(tag).join(', ') || 'no issue');
      assert.equal(raised.severity, severity);
    });
  }

  it('judges a roll reading @status against the library statuses (#3016)', () => {
    const reads = (statuses) => (edit) => {
      edit.library.statuses = statuses;
      block(edit.library).roll = '1d100 + @status.molten';
    };
    assert.deepEqual(tagsAfter(reads([{ id: 'molten', label: 'Molten' }])), []);
    assert.deepEqual(tagsAfter(reads(undefined)), [
      'iterativeCircumstanceRollInvalid@circumstance:null',
    ]);
  });

  it('the copy and the Validation group of a library issue are the Sessions group', () => {
    const { issues } = issuesAfter(({ library }) => {
      block(library).startId = null;
    });
    const [issue] = issues;
    assert.equal(issue.kind, 'system');
    assert.equal(issue.entityName, 'Forge', 'a block issue is named by the system');
    assert.equal(overviewIssueGroup(issue), 'sessions');
    const { issues: named } = issuesAfter(({ library }) => {
      listed(library, 'good').range = { min: 90, max: 61 };
    });
    assert.equal(named[0].entityName, 'Good');
  });
});

describe('what each circumstance code reads', () => {
  it('raises no library row while circumstances are off or absent, but an invalid entry warns', () => {
    const off = (world) => {
      withoutReferences(world);
      block(world.library).enabled = false;
      block(world.library).startId = null;
      listed(world.library, 'good').range = { min: 1, max: 90 };
    };
    assert.deepEqual(tagsAfter(off), []);
    const offAndEmpty = (world) => {
      off(world);
      block(world.library).list = [];
    };
    assert.deepEqual(tagsAfter(offAndEmpty), [], 'an off system with none is not empty');
    const absent = (world) => {
      withoutReferences(world);
      delete world.library.circumstances;
    };
    assert.deepEqual(tagsAfter(absent), []);
    const { issues } = issuesAfter((world) => {
      off(world);
      listed(world.library, 'good').checkBonus = '2';
    });
    assert.deepEqual(issues.map(tag), ['iterativeCircumstancesInvalid@circumstance:good']);
    assert.equal(issues[0].severity, 'warning');
  });

  it('an unreadable block is critical unless it is explicitly off', () => {
    for (const [circumstances, severity] of [
      ['on', 'critical'],
      [{ list: 'x' }, 'critical'],
      [{ enabled: 'yes' }, 'critical'],
      [{ enabled: false, list: 'x' }, 'warning'],
    ]) {
      const { issues } = issuesAfter(({ library }) => {
        library.circumstances = circumstances;
        library.actions[0].availability.rules = [];
      });
      const invalid = issues.find((issue) => issue.code === 'iterativeCircumstancesInvalid');
      assert.equal(invalid?.severity, severity, JSON.stringify(circumstances));
      assert.equal(invalid.entityId, null);
    }
  });

  it('judges no start and no range of an empty list, which is only empty', () => {
    const tags = tagsAfter(({ library }) => {
      block(library).list = [];
      block(library).startId = null;
      library.actions[0].availability.rules = [];
    });
    assert.ok(tags.includes('iterativeCircumstancesEmpty@circumstance:null'));
    assert.ok(
      tags.every((entry) => !/StartMissing|NeverChanges|RollGaps/u.test(entry)),
      tags.join(', ')
    );
  });

  it('ignores an always-follower’s roll and range, which are never rolled', () => {
    const tags = tagsAfter(({ library }) => {
      Object.assign(listed(library, 'good').next, { always: true, roll: '@check.value' });
      listed(library, 'good').next.range = { min: 9, max: 1 };
    });
    assert.deepEqual(tags, []);
  });

  it('raises a gap and an unreachable range only for an exact roll', () => {
    const edits = ({ library }) => {
      block(library).roll = '1d100 + @counter.heat';
      listed(library, 'good').range = { min: 62, max: 90 };
      listed(library, 'poor').range = { min: 200, max: null };
    };
    assert.deepEqual(tagsAfter(edits), []);
  });

  it('reads a range that holds no whole total as unreachable', () => {
    const tags = tagsAfter(({ library }) => {
      block(library).list.push({ id: 'odd', label: 'Odd', range: { min: 60.2, max: 60.8 } });
    });
    assert.ok(tags.includes('iterativeCircumstanceUnreachable@circumstance:odd'), tags);
  });

  it('reads the exact span of NdF ± k, and nothing else', () => {
    assert.deepEqual(exactRollSpan('1d100'), { low: 1, high: 100 });
    assert.deepEqual(exactRollSpan('d20'), { low: 1, high: 20 });
    assert.deepEqual(exactRollSpan(' 2d6 + 3 '), { low: 5, high: 15 });
    assert.deepEqual(exactRollSpan('3d4-1'), { low: 2, high: 11 });
    for (const roll of ['1d6x', '2d20kh', '1d6 * 2', '5', '1d6 + 1d4', null]) {
      assert.equal(exactRollSpan(roll), null, String(roll));
    }
  });

  it('allows the start on step 1 even under an Only list that names none', () => {
    const tags = tagsAfter(({ recipe }) => {
      recipe.steps[0].iterative.circumstances = { mode: 'only', circumstanceIds: [] };
    });
    assert.deepEqual(tags, []);
  });

  it('judges an unreadable step list as an invalid entry, and raises no step code while off', () => {
    const invalid = tagsAfter(({ recipe }) => {
      laterStep(recipe).circumstances = { mode: 'some', circumstanceIds: ['good'] };
    });
    assert.deepEqual(invalid, ['iterativeInvalidEntry@recipe:r-blade']);
    const offAndEmpty = tagsAfter(({ library, recipe }) => {
      block(library).enabled = false;
      laterStep(recipe).circumstances = { mode: 'only', circumstanceIds: [] };
    });
    assert.ok(offAndEmpty.every((entry) => !entry.startsWith('iterativeStepNoCircumstance')));
  });

  it('addresses a recipe code to the step that raises it', () => {
    const { issues } = issuesAfter(({ recipe }) => {
      laterStep(recipe).circumstances = { mode: 'only', circumstanceIds: [] };
    });
    const [issue] = issues;
    assert.equal(issue.code, 'iterativeStepNoCircumstance');
    assert.equal(issue.stepIndex, 1);
    assert.equal(issue.stepId, 's-2');
    assert.equal(issue.blocks, 'enable');
  });
});

describe('iterativeStartBlockers and the circumstances', () => {
  const blockers = (edit) => {
    const { issues, recipe } = issuesAfter(edit);
    return iterativeStartBlockers(issues, recipe).map(tag);
  };

  it('refuses every start for a critical circumstance issue, whichever recipe', () => {
    const overlap = ({ library }) => {
      listed(library, 'good').range = { min: 60, max: 90 };
    };
    assert.deepEqual(blockers(overlap), ['iterativeCircumstanceRangesOverlap@circumstance:good']);
    const { issues } = issuesAfter(overlap);
    const other = new Recipe({ ...clone(RECIPE), id: 'r-other' });
    assert.deepEqual(iterativeStartBlockers(issues, other).map(tag), [
      'iterativeCircumstanceRangesOverlap@circumstance:good',
    ]);
  });

  it('never refuses for a circumstance warning, or an invalid block that is explicitly off', () => {
    assert.deepEqual(
      blockers(({ library }) => {
        listed(library, 'good').range = { min: 62, max: 90 };
      }),
      []
    );
    assert.deepEqual(
      blockers((world) => {
        withoutReferences(world);
        world.library.circumstances = { enabled: false, list: 'x' };
      }),
      []
    );
  });

  it('refuses for an action rule naming no circumstance only where the action is allowed', () => {
    const unknown = ({ library }) => {
      library.actions[0].availability.rules = [{ ...GOOD_ONLY, circumstanceIds: ['fair'] }];
    };
    assert.deepEqual(blockers(unknown), ['iterativeUnknownCircumstance@action:stoke']);
  });
});

describe('a circumstance rule inside a Modifier’s While (E5 × E6, issue 3017)', () => {
  const modifier = (rule) => ({
    id: 'steady',
    name: 'Steady',
    op: 'add',
    target: 'increase',
    counterId: 'heat',
    from: { kind: 'action', actionId: 'stoke' },
    amount: '1',
    when: { combine: 'all', rules: [rule] },
  });
  const withModifier = (rule) => (world) => {
    world.library.actionAdjustments = [modifier(rule)];
  };

  it('raises nothing for a circumstance the list holds', () => {
    assert.deepEqual(tagsAfter(withModifier(GOOD_ONLY)), []);
  });

  it('raises the unknown-circumstance code on the Modifier, and refuses its recipes’ starts', () => {
    const unknown = withModifier({ ...GOOD_ONLY, circumstanceIds: ['fair'] });
    assert.deepEqual(tagsAfter(unknown), ['iterativeUnknownCircumstance@actionAdjustment:steady']);
    const { issues, recipe, system } = issuesAfter(unknown);
    assert.deepEqual(iterativeStartBlockers(issues, recipe, system).map(tag), [
      'iterativeUnknownCircumstance@actionAdjustment:steady',
    ]);
  });

  it('warns, and refuses nothing, for a rule read while circumstances are off', () => {
    const off = (world) => {
      withoutReferences(world);
      world.library.circumstances.enabled = false;
      withModifier(GOOD_ONLY)(world);
    };
    assert.deepEqual(tagsAfter(off), ['iterativeCircumstanceRuleWhileOff@actionAdjustment:steady']);
    const { issues, recipe, system } = issuesAfter(off);
    assert.deepEqual(iterativeStartBlockers(issues, recipe, system), []);
  });
});

describe('a circumstance roll that reads a Recipe Value (E5 × E6, issue 3017)', () => {
  const rollWith = (formula) => (world) => {
    block(world.library).roll = formula;
  };

  it('reads a known Recipe Value, and flags an unknown one as an invalid roll', () => {
    const known = (world) => {
      world.library.recipeValues = [{ id: 'temper', label: 'Temper', defaultValue: 1 }];
      rollWith('1d100 + @recipe.temper')(world);
    };
    assert.deepEqual(tagsAfter(known), []);
    assert.deepEqual(tagsAfter(rollWith('1d100 + @recipe.temper')), [
      'iterativeCircumstanceRollInvalid@circumstance:null',
    ]);
  });
});

describe('the roots a circumstance roll reads (issue 3017 P2)', () => {
  const rollWith = (formula) => (world) => {
    block(world.library).roll = formula;
  };
  const followWith = (formula) => (world) => {
    listed(world.library, 'good').next.roll = formula;
  };

  it('judges the roll’s and a rolled follower’s counter and circumstance ids against the library', () => {
    assert.deepEqual(tagsAfter(rollWith('1d100 + @counter.heat + @circumstance.good')), []);
    assert.deepEqual(tagsAfter(rollWith('1d100 + @counter.ghost')), [
      'iterativeCircumstanceRollInvalid@circumstance:null',
      'iterativeUnknownCounter@recipe:r-blade',
    ]);
    assert.deepEqual(tagsAfter(rollWith('1d100 + @circumstance.fair')), [
      'iterativeCircumstanceRollInvalid@circumstance:null',
    ]);
    assert.deepEqual(tagsAfter(followWith('1d6 + @max.ghost')), [
      'iterativeCircumstanceRollInvalid@circumstance:good',
      'iterativeUnknownCounter@recipe:r-blade',
    ]);
  });

  it('judges the counters the rolls read on each recipe while on, as unknown or unset', () => {
    const ember = (world) => {
      world.library.counters.push({ id: 'ember', label: 'Ember', limit: 'none' });
    };
    const untracked = (world) => {
      ember(world);
      rollWith('1d100 + @counter.ember')(world);
    };
    assert.deepEqual(tagsAfter(untracked), ['iterativeUnknownCounter@recipe:r-blade']);
    const unset = (world) => {
      ember(world);
      world.recipe.iterative.counters.push({ counterId: 'ember', start: 0 });
      followWith('1d6 + @max.ember')(world);
    };
    assert.deepEqual(tagsAfter(unset), ['iterativeExpressionBoundUnset@recipe:r-blade']);
    const off = (world) => {
      withoutReferences(world);
      world.library.circumstances.enabled = false;
      untracked(world);
    };
    assert.deepEqual(tagsAfter(off), []);
  });

  it('carries the counters the rolls read in the terms subset while on', () => {
    const library = clone(LIBRARY);
    library.counters.push({ id: 'ember', label: 'Ember', limit: 'global', min: 0, max: 9 });
    block(library).roll = '1d100 + @min.ember';
    const ids = (lib) => iterativeTermsSubset(RECIPE, lib).counters.map((counter) => counter.id);
    assert.deepEqual(ids(library), ['heat', 'ember']);
    block(library).enabled = false;
    assert.deepEqual(ids(library), ['heat']);
  });
});

describe('an expression that reads @circumstance (issue 3017 P2)', () => {
  const amount = (text) => (world) => {
    world.library.actions[0].effects[0].amount = text;
  };

  it('raises the unknown-circumstance code on the action for an id the list lacks', () => {
    assert.deepEqual(tagsAfter(amount('1 + @circumstance.good')), []);
    const unknown = amount('@circumstance.fair');
    assert.deepEqual(tagsAfter(unknown), ['iterativeUnknownCircumstance@action:stoke']);
    const { issues, recipe, system } = issuesAfter(unknown);
    assert.deepEqual(iterativeStartBlockers(issues, recipe, system).map(tag), [
      'iterativeUnknownCircumstance@action:stoke',
    ]);
  });

  it('warns on the action, and refuses nothing, for a read while circumstances are off', () => {
    const off = (world) => {
      withoutReferences(world);
      world.library.circumstances.enabled = false;
      amount('@circumstance.good')(world);
    };
    assert.deepEqual(tagsAfter(off), ['iterativeCircumstanceRuleWhileOff@action:stoke']);
    const { issues, recipe, system } = issuesAfter(off);
    assert.deepEqual(iterativeStartBlockers(issues, recipe, system), []);
  });

  it('judges an Every-session Effect amount the same way', () => {
    const everySession = (text) => (world) => {
      world.library.everySession = [
        {
          id: 'cool',
          when: { combine: 'all', rules: [] },
          target: { kind: 'counter', counterId: 'heat' },
          op: 'subtract',
          amount: text,
        },
      ];
    };
    assert.deepEqual(tagsAfter(everySession('@circumstance.poor')), []);
    assert.deepEqual(tagsAfter(everySession('@circumstance.fair')), [
      'iterativeUnknownCircumstance@everySession:cool',
    ]);
  });

  describe('in an Action Adjustment’s amount', () => {
    const adjusting = (text) => (world) => {
      world.library.actionAdjustments = [
        {
          id: 'steady',
          name: 'Steady',
          op: 'add',
          target: 'increase',
          counterId: 'heat',
          from: { kind: 'action', actionId: 'stoke' },
          amount: text,
          when: { combine: 'all', rules: [] },
        },
      ];
    };

    it('raises nothing for a circumstance the list holds', () => {
      assert.deepEqual(tagsAfter(adjusting('@circumstance.good')), []);
    });

    it('raises the unknown-circumstance code on the adjustment, and refuses its starts', () => {
      const unknown = adjusting('@circumstance.fair');
      assert.deepEqual(tagsAfter(unknown), [
        'iterativeUnknownCircumstance@actionAdjustment:steady',
      ]);
      const { issues, recipe, system } = issuesAfter(unknown);
      assert.deepEqual(iterativeStartBlockers(issues, recipe, system).map(tag), [
        'iterativeUnknownCircumstance@actionAdjustment:steady',
      ]);
    });

    it('warns, and refuses nothing, for a read while circumstances are off', () => {
      const off = (world) => {
        withoutReferences(world);
        world.library.circumstances.enabled = false;
        adjusting('@circumstance.good')(world);
      };
      assert.deepEqual(tagsAfter(off), [
        'iterativeCircumstanceRuleWhileOff@actionAdjustment:steady',
      ]);
      const { issues, recipe, system } = issuesAfter(off);
      assert.deepEqual(iterativeStartBlockers(issues, recipe, system), []);
    });
  });
});
