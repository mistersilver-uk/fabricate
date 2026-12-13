/** The circumstance model and its readiness branches judge ranges, rules, refusals and defaults. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { createReadinessWorld } from './helpers/iterativeReadinessWorld.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { normalizeStepIterative } = await import('../src/models/iterativeStepConfig.js');
const { iterativeLabels } = await import('../src/systems/iterative/stepTerms.js');
const { circumstancesOn } = await import('../src/systems/iterative/circumstanceAdvance.js');
const { CIRCUMSTANCE_READINESS_MESSAGES, exactRollSpan } =
  await import('../src/systems/iterative/circumstanceReadiness.js');
const { counterRuleFault, normalizeCounterRule } =
  await import('../src/systems/normalize/iterativeCounterRule.js');
const { evaluateCounterRule } = await import('../src/systems/iterative/counterRule.js');
const { iterativeStartRefusal } = await import('../src/systems/iterative/iterativeCraftGate.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');
const { findAttemptEntry } = await import('../src/systems/iterative/iterativeStepState.js');
const { circumstanceEntryFault, normalizeCircumstances } =
  await import('../src/systems/normalize/iterativeCircumstances.js');
const { ITERATIVE_LIBRARY_VERSION, normalizeIterativeLibrary } =
  await import('../src/systems/normalize/iterativeLibrary.js');

const HEAT_AT_TEN = { source: 'counter', counterId: 'heat', op: '>=', value: 10 };
const GOOD_ONLY = { source: 'circumstance', op: 'in', circumstanceIds: ['good'] };
const UNKNOWN = { ...GOOD_ONLY, circumstanceIds: ['fair'] };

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
  circumstances: {
    enabled: true,
    startId: 'normal',
    roll: '1d100',
    list: [
      { id: 'normal', label: 'Normal', range: { min: 1, max: 60 } },
      { id: 'good', label: 'Good', range: { min: 61, max: 100 } },
    ],
  },
};

const stepConfig = (extra = {}) => ({
  actions: { mode: 'only', actionIds: ['stoke'] },
  success: [HEAT_AT_TEN],
  failure: [GOOD_ONLY],
  ...extra,
});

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
      iterative: stepConfig(),
      resultGroups: [{ id: 'g', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] }],
    },
  ],
};

const clone = (value) => JSON.parse(JSON.stringify(value));
const tag = (issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`;
const entryOf = (raw) => normalizeCircumstances({ list: [{ id: 'good', ...raw }] }).list[0];
const stepWith = (circumstances) => ({ success: [], circumstances });

function worldAfter(edit = () => {}) {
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
    system: world.system,
    recipe: recipes[0],
    issues: evaluateIterativeReadiness(world.system, recipes),
  };
}

const tagsAfter = (edit) => worldAfter(edit).issues.map(tag);

const range = (min, max) => ({ min, max });

/** The circumstances an edit leaves: `[id, range]` rows in order, rolled by `roll`. */
const tableOf =
  (roll, rows) =>
  ({ library }) => {
    library.circumstances.roll = roll;
    library.circumstances.list = rows.map(([id, span]) => ({
      id,
      label: id[0].toUpperCase() + id.slice(1),
      range: span,
    }));
  };

const noReferences = ({ library, recipe }) => {
  library.actions[0].availability.rules = [];
  for (const step of recipe.steps) step.iterative.failure = [];
};

describe('the span of an exact roll', () => {
  it('reads d1, a zero or negative shift and a spaced shift', () => {
    assert.deepEqual(exactRollSpan('d1'), { low: 1, high: 1 });
    assert.deepEqual(exactRollSpan('1d1'), { low: 1, high: 1 });
    assert.deepEqual(exactRollSpan('2d6-0'), { low: 2, high: 12 });
    assert.deepEqual(exactRollSpan('1d6 - 10'), { low: -9, high: -4 });
    assert.deepEqual(exactRollSpan('1d6+ 2'), { low: 3, high: 8 });
  });

  it('reads anything but a whole NdF ± k as no span', () => {
    for (const roll of ['x1d6', '1D6', '1d6 +', '3d6kh2', 5]) {
      assert.equal(exactRollSpan(roll), null, String(roll));
    }
  });

  const GAPS = 'iterativeCircumstanceRollGaps@circumstance:null';
  const unreachable = (id) => `iterativeCircumstanceUnreachable@circumstance:${id}`;
  const TABLE = [
    [
      'two dice, the totals covered',
      '2d6',
      [
        ['normal', range(2, 7)],
        ['good', range(8, 12)],
      ],
      [],
    ],
    [
      'a range running past the span',
      '2d6',
      [
        ['normal', range(2, 7)],
        ['good', range(8, 20)],
      ],
      [],
    ],
    [
      'two dice, a total uncovered',
      '2d6',
      [
        ['normal', range(2, 7)],
        ['good', range(9, 12)],
      ],
      [GAPS],
    ],
    [
      'a shifted span covered',
      '1d100 - 1',
      [
        ['normal', range(0, 59)],
        ['good', range(60, 99)],
      ],
      [],
    ],
    [
      'a shifted span, its lowest total uncovered',
      '1d100 - 1',
      [
        ['normal', range(1, 59)],
        ['good', range(60, 99)],
      ],
      [GAPS],
    ],
    [
      'a d1 covered',
      'd1',
      [
        ['normal', range(1, 1)],
        ['good', null],
      ],
      [],
    ],
    [
      'a d1, a range above its one total',
      'd1',
      [
        ['normal', range(2, 5)],
        ['good', range(1, 1)],
      ],
      [unreachable('normal')],
    ],
    [
      'a range wholly below the span',
      '1d100',
      [
        ['normal', range(-10, 0)],
        ['good', range(1, 100)],
      ],
      [unreachable('normal')],
    ],
    [
      'the highest total uncovered',
      '1d100',
      [
        ['normal', range(1, 60)],
        ['good', range(61, 99)],
      ],
      [GAPS],
    ],
    [
      'the lowest total uncovered',
      '1d100',
      [
        ['normal', range(2, 60)],
        ['good', range(61, 100)],
      ],
      [GAPS],
    ],
    [
      'ranges listed out of order',
      '1d100',
      [
        ['good', range(61, 100)],
        ['normal', range(1, 60)],
      ],
      [],
    ],
    [
      'no coverage for a roll that does not work',
      '1d6 +',
      [
        ['normal', range(1, 60)],
        ['good', range(61, 100)],
      ],
      ['iterativeCircumstanceRollInvalid@circumstance:null'],
    ],
  ];

  for (const [name, roll, rows, expected] of TABLE) {
    it(`judges ${name}`, () => {
      assert.deepEqual(tagsAfter(tableOf(roll, rows)), expected);
    });
  }
});

describe('range edges', () => {
  it('does not invert a range of one total', () => {
    const tags = tagsAfter(({ library }) => {
      library.circumstances.list[1].range = range(61, 61);
    });
    assert.ok(!tags.includes('iterativeCircumstanceRangeInverted@circumstance:good'), tags);
  });

  it('reads an open end as unbounded when two ranges meet', () => {
    const lowOpen = (max) =>
      tableOf('1d100', [
        ['normal', range(null, max)],
        ['good', range(61, 100)],
      ]);
    assert.deepEqual(tagsAfter(lowOpen(60)), []);
    assert.deepEqual(tagsAfter(lowOpen(61)), [
      'iterativeCircumstanceRangesOverlap@circumstance:good',
    ]);
    const highOpen = tableOf('1d100', [
      ['normal', range(1, 70)],
      ['good', range(61, null)],
    ]);
    assert.deepEqual(tagsAfter(highOpen), ['iterativeCircumstanceRangesOverlap@circumstance:good']);
  });

  it('reports an inverted range once and judges it no further', () => {
    const tags = tagsAfter(({ library }) => {
      library.circumstances.list[1].range = range(100, 61);
    });
    assert.ok(tags.includes('iterativeCircumstanceRangeInverted@circumstance:good'), tags);
    assert.ok(!tags.includes('iterativeCircumstanceUnreachable@circumstance:good'), tags);
  });

  it('names two blank labels as two unnamed circumstances and no repeat', () => {
    const tags = tagsAfter(({ library }) => {
      library.circumstances.list[0].label = '';
      library.circumstances.list[1].label = '  ';
    });
    assert.deepEqual(tags, [
      'iterativeCircumstanceUnnamed@circumstance:normal',
      'iterativeCircumstanceUnnamed@circumstance:good',
    ]);
  });

  it('blocks on a roll persisted as null', () => {
    const { issues } = worldAfter(({ library }) => {
      library.circumstances.roll = null;
    });
    assert.deepEqual(issues.map(tag), ['iterativeCircumstanceRollInvalid@circumstance:null']);
    assert.equal(issues[0].severity, 'critical');
  });
});

describe('a table that never changes', () => {
  const neverChanges = (list) =>
    tagsAfter(({ library }) => {
      library.circumstances.list = list;
    }).includes('iterativeCircumstanceNeverChanges@circumstance:null');
  const plain = (id) => ({ id, label: id });

  it('changes through a follower alone or a range alone, and not through neither', () => {
    const follower = { circumstanceId: 'good', always: true };
    assert.equal(neverChanges([{ ...plain('normal'), next: follower }, plain('good')]), false);
    assert.equal(
      neverChanges([{ ...plain('normal'), range: range(1, 100) }, plain('good')]),
      false
    );
    assert.equal(neverChanges([plain('normal'), plain('good')]), true);
  });
});

describe('a rule or list naming a circumstance', () => {
  it('names an unknown one while off or absent, and a known one only as read while off', () => {
    const off = tagsAfter(({ library }) => {
      library.circumstances.enabled = false;
      library.actions[0].availability.rules = [UNKNOWN];
    });
    assert.ok(off.includes('iterativeUnknownCircumstance@action:stoke'), off);
    assert.ok(off.includes('iterativeCircumstanceRuleWhileOff@action:stoke'), off);
    const absent = tagsAfter(({ library }) => {
      delete library.circumstances;
    });
    assert.ok(absent.includes('iterativeUnknownCircumstance@action:stoke'), absent);
    assert.ok(absent.includes('iterativeUnknownCircumstance@recipe:r-blade'), absent);
    const known = tagsAfter(({ library }) => {
      library.circumstances.enabled = false;
    });
    assert.ok(known.includes('iterativeCircumstanceRuleWhileOff@action:stoke'), known);
    assert.ok(
      known.every((entry) => !entry.startsWith('iterativeUnknownCircumstance')),
      known
    );
  });

  it('reads an effect’s When rules and a step’s success rules', () => {
    const effect = tagsAfter(({ library }) => {
      library.actions[0].effects[0].when.rules = [HEAT_AT_TEN, UNKNOWN];
    });
    assert.deepEqual(effect, ['iterativeUnknownCircumstance@action:stoke']);
    const success = tagsAfter(({ recipe }) => {
      recipe.steps[0].iterative.success = [HEAT_AT_TEN, UNKNOWN];
    });
    assert.deepEqual(success, ['iterativeUnknownCircumstance@recipe:r-blade']);
  });

  it('judges no rule that does not parse, and no Only mode on an All list', () => {
    const unparsed = tagsAfter(({ library }) => {
      library.actions[0].availability.rules = [
        { ...UNKNOWN, op: '>=' },
        { source: 'circumstance', circumstanceIds: 'fair' },
      ];
    });
    assert.ok(
      unparsed.every((entry) => !entry.startsWith('iterativeUnknownCircumstance')),
      unparsed
    );
    const allowsAll = tagsAfter(({ recipe }) => {
      recipe.steps[1].iterative.circumstances = { mode: 'all', circumstanceIds: [] };
    });
    assert.deepEqual(allowsAll, []);
  });

  it('is on only for a readable block that is explicitly on', () => {
    const on = (circumstances) => circumstancesOn({ circumstances });
    assert.equal(on(LIBRARY.circumstances), true);
    const notOn = [undefined, null, 'on', { enabled: false }, { enabled: true, list: 'x' }];
    for (const circumstances of [...notOn, { enabled: 'yes' }]) {
      assert.equal(on(circumstances), false, JSON.stringify(circumstances));
    }
  });
});

describe('the start refusal, through the gate and per recipe', () => {
  it('refuses the real start for a critical circumstance issue only', () => {
    const refused = worldAfter(({ library }) => {
      library.circumstances.list[1].range = range(60, 100);
    });
    const refusal = iterativeStartRefusal(refused.system, refused.recipe);
    assert.equal(
      refusal.detail.message,
      CIRCUMSTANCE_READINESS_MESSAGES.iterativeCircumstanceRangesOverlap,
      'the refusal carries the message its readiness code holds'
    );
    assert.notEqual(
      refusal.detail.message,
      CIRCUMSTANCE_READINESS_MESSAGES.iterativeCircumstanceRollGaps,
      'and it is not the gaps-case message'
    );
    assert.deepEqual(
      { ...refusal, detail: { code: refusal.detail.code } },
      {
        success: false,
        reason: 'iterative-not-ready',
        detail: { code: 'iterativeCircumstanceRangesOverlap' },
      }
    );
    const gaps = worldAfter(({ library }) => {
      library.circumstances.list[1].range = range(62, 100);
    });
    assert.equal(iterativeStartRefusal(gaps.system, gaps.recipe), null);
    const off = worldAfter((world) => {
      noReferences(world);
      world.library.circumstances = { enabled: false, list: 'x' };
    });
    assert.deepEqual(off.issues.map(tag), ['iterativeCircumstancesInvalid@circumstance:null']);
    assert.equal(iterativeStartRefusal(off.system, off.recipe), null);
  });

  it('keeps a recipe or action issue to the recipe or action it names', () => {
    const other = (actionIds) =>
      new Recipe({
        ...clone(RECIPE),
        id: 'r-other',
        steps: clone(RECIPE).steps.map((step) => ({
          ...step,
          iterative: { ...step.iterative, actions: { mode: 'only', actionIds } },
        })),
      });
    const stepList = worldAfter(({ recipe }) => {
      recipe.steps[1].iterative.circumstances = { mode: 'only', circumstanceIds: [] };
    });
    assert.deepEqual(stepList.issues.map(tag), ['iterativeStepNoCircumstance@recipe:r-blade']);
    assert.deepEqual(iterativeStartBlockers(stepList.issues, other(['stoke'])), []);
    const unknown = worldAfter(({ library }) => {
      library.actions[0].availability.rules = [UNKNOWN];
    });
    assert.deepEqual(iterativeStartBlockers(unknown.issues, other(['inspect'])).map(tag), []);
    assert.deepEqual(iterativeStartBlockers(unknown.issues, other(['stoke'])).map(tag), [
      'iterativeUnknownCircumstance@action:stoke',
    ]);
  });

  it('reports only the version when the library is newer, its block kept verbatim', () => {
    const newer = {
      version: ITERATIVE_LIBRARY_VERSION + 1,
      counters: [],
      actions: [],
      circumstances: { enabled: 'yes', junk: 1 },
    };
    assert.deepEqual(normalizeIterativeLibrary(newer), newer);
    const system = { id: 's', resolutionMode: 'iterative', iterative: newer };
    assert.deepEqual(
      evaluateIterativeReadiness(system, []).map((issue) => issue.code),
      ['iterativeVersionUnsupported']
    );
  });
});

describe('the entry and block defaults', () => {
  it('keeps a range that is not a plain object of finite or null ends', () => {
    const ranges = [[1, 2], 5, range(NaN, null), range(Infinity, null)];
    for (const bad of [...ranges, { min: 1, max: '2' }]) {
      assert.equal(circumstanceEntryFault({ range: bad }), 'range', String(JSON.stringify(bad)));
    }
    assert.equal(circumstanceEntryFault({ checkBonus: NaN }), 'checkBonus');
  });

  it('reads a null bonus as 0 and a label that is not text as blank', () => {
    assert.equal(circumstanceEntryFault({ checkBonus: null }), null);
    assert.equal(entryOf({ checkBonus: null }).checkBonus, 0);
    assert.equal(entryOf({ label: 7 }).label, '');
  });

  it('restores the follower roll and range defaults, and writes a null roll as null', () => {
    const next = (extra) => entryOf({ next: { circumstanceId: 'poor', ...extra } }).next;
    assert.deepEqual(next({ range: null }).range, range(1, 100));
    assert.equal(next({ roll: '  ' }).roll, '1d100');
    assert.equal(next({ roll: null }).roll, null);
  });
});

describe('a step list and a rule list', () => {
  it('keeps a list that is not an object as authored, and an Only with no ids as none', () => {
    assert.deepEqual(normalizeStepIterative(stepWith(['good'])).circumstances, ['good']);
    assert.deepEqual(normalizeStepIterative(stepWith({ mode: 'only' })).circumstances, {
      mode: 'only',
      circumstanceIds: [],
    });
  });

  it('keeps a circumstance rule in the step’s success and failure lists', () => {
    const notPoor = { source: 'circumstance', op: 'notIn', circumstanceIds: ['poor'] };
    const step = normalizeStepIterative({
      success: [{ source: 'circumstance', circumstanceIds: ['good'] }],
      failure: [notPoor],
    });
    assert.deepEqual(step.success, [GOOD_ONLY]);
    assert.deepEqual(step.failure, [notPoor]);
  });

  const rule = (extra = {}) => ({ source: 'circumstance', circumstanceIds: ['good'], ...extra });
  const facts = (circumstanceId) => ({ counters: new Map(), sessionCount: 0, circumstanceId });

  it('reads a null op as in, holds an absent op as in, and drops keys it does not own', () => {
    assert.equal(counterRuleFault(rule({ op: null })), null);
    assert.deepEqual(normalizeCounterRule(rule({ op: null })), rule({ op: 'in' }));
    assert.equal(evaluateCounterRule(rule(), facts('good')), true);
    const normalized = normalizeCounterRule(
      rule({ circumstanceIds: ['b', 'a', 'b'], counterId: 'heat', value: 3, junk: 1 })
    );
    assert.deepEqual(Object.keys(normalized), ['source', 'op', 'circumstanceIds']);
    assert.deepEqual(normalized.circumstanceIds, ['b', 'a']);
  });

  it('holds nothing for a rule that does not parse, notIn included', () => {
    const empty = rule({ op: 'notIn', circumstanceIds: [] });
    assert.equal(evaluateCounterRule(empty, facts('poor')), false);
    assert.equal(evaluateCounterRule(rule({ op: 'out' }), facts('poor')), false);
  });
});

describe('the logged entry and the labels', () => {
  it('answers null for an entry logged before circumstances', () => {
    const log = [{ requestId: 'abcdabcd', attempt: 1, rolls: [] }];
    const run = { steps: [{ iterative: { log, terminal: null, rest: null } }] };
    const { attempt } = findAttemptEntry(run, 'abcdabcd');
    assert.equal(attempt.circumstance, null);
    assert.deepEqual(attempt.used, []);
  });

  it('labels no circumstance for a block whose list is not an array', () => {
    assert.deepEqual(iterativeLabels({ circumstances: { list: 'x' } }).circumstances, []);
    assert.deepEqual(iterativeLabels({ circumstances: 'on' }).circumstances, []);
  });
});
