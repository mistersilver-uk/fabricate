/** Readiness and start blocking for Workpiece Statuses and Every-session Effects (#3016). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');
const { evaluateIterativeReadiness, ITERATIVE_READINESS_MESSAGES } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');

const heatAt = (value) => ({ source: 'counter', counterId: 'heat', op: '>=', value });
const statusRule = (...statusIds) => ({ source: 'status', op: 'in', statusIds });
const counterEffect = () => ({ kind: 'counter', counterId: 'heat' });

const applies = (statusId, amount = '2') => ({
  id: `apply${statusId}`,
  target: { kind: 'status', statusId },
  op: 'apply',
  amount,
});

const action = (id, extra = {}) => ({
  id,
  label: id,
  check: 'none',
  availability: { rules: [] },
  costs: [],
  effects: [],
  ...extra,
});

const everySession = (id, extra = {}) => ({
  id,
  target: counterEffect(),
  op: 'subtract',
  amount: '1',
  ...extra,
});

/** A library that raises nothing: statuses, a status effect, a status rule and two every-session effects. */
const library = () => ({
  counters: [
    { id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 },
    { id: 'ember', label: 'Ember', limit: 'global', min: 0, max: 5 },
  ],
  actions: [
    action('stoke', {
      availability: { rules: [statusRule('brittle')] },
      effects: [
        applies('molten'),
        { ...applies('brittle', ''), id: 'crack' },
        { ...applies('brittle'), id: 'mend', op: 'remove', amount: '' },
      ],
    }),
    action('tap', {
      effects: [{ id: 'warm', target: counterEffect(), op: 'add', amount: '1' }],
    }),
  ],
  statuses: [
    { id: 'molten', label: 'Molten', maxStacks: 3 },
    { id: 'brittle', label: 'Brittle' },
  ],
  everySession: [
    everySession('cool', { when: { rules: [statusRule('molten'), heatAt(1)] } }),
    everySession('flare', { op: 'add', amount: '1d4 + @counter.heat' }),
  ],
});

const recipe = (actionIds, extra = {}) => ({
  id: `r-${actionIds.join('-')}`,
  name: 'Blade',
  craftingSystemId: 'sys-it',
  iterative: {
    counters: [{ counterId: 'heat', start: 2, target: 12 }],
    step: { actions: { mode: 'only', actionIds }, success: [heatAt(10)], ...extra },
  },
  ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
  resultGroups: [{ id: 'g', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] }],
});

const STOKER = recipe(['stoke']);
const TAPPER = recipe(['tap']);

const systemOf = (lib) => ({
  id: 'sys-it',
  name: 'Forge',
  resolutionMode: 'iterative',
  features: { multiStepRecipes: true },
  craftingCheck: { routed: {} },
  iterative: normalizeIterativeLibrary(lib),
});

/** The world after `edit` mutates a fresh library. */
function world(edit = () => {}, recipes = [STOKER, TAPPER]) {
  const lib = library();
  edit(lib);
  const system = systemOf(lib);
  const issues = evaluateIterativeReadiness(
    system,
    recipes.map((entry) => new Recipe(structuredClone(entry)))
  );
  return { system, issues };
}

const tag = (issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`;
const tags = (issues) => issues.map(tag);
const blockersOf = ({ system, issues }, entry) =>
  tags(iterativeStartBlockers(issues, new Recipe(structuredClone(entry)), system));

describe('the status readiness codes', () => {
  it('carries both new messages', () => {
    assert.equal(
      ITERATIVE_READINESS_MESSAGES.iterativeUnknownStatus,
      'A status reference names a status that does not exist.'
    );
    assert.equal(
      ITERATIVE_READINESS_MESSAGES.iterativeStatusNameInvalid,
      'A status has no name, or shares its name with another.'
    );
  });

  it('raises nothing for a library of statuses, status effects and every-session effects', () => {
    assert.deepEqual(tags(world().issues), []);
  });

  it('raises iterativeUnknownStatus wherever a reference names a missing status', () => {
    const cases = [
      [
        (lib) => {
          lib.actions[1].effects.push(applies('ghost'));
        },
        'action:tap',
      ],
      [(lib) => (lib.actions[1].availability.rules = [statusRule('ghost')]), 'action:tap'],
      [
        (lib) => (lib.everySession[1].when = { rules: [statusRule('ghost')] }),
        'everySession:flare',
      ],
    ];
    for (const [edit, where] of cases) {
      assert.deepEqual(tags(world(edit).issues), [`iterativeUnknownStatus@${where}`]);
    }
    const stepped = world(() => {}, [recipe(['tap'], { failure: [statusRule('ghost')] })]);
    assert.deepEqual(tags(stepped.issues), ['iterativeUnknownStatus@recipe:r-tap']);
    const produced = world(() => {}, [
      {
        ...recipe(['tap']),
        resultGroups: [
          {
            id: 'g',
            name: 'Blade',
            results: [],
            producedWhen: [{ end: 'success', rules: [statusRule('ghost')] }],
          },
        ],
      },
    ]);
    assert.deepEqual(tags(produced.issues), ['iterativeUnknownStatus@recipe:r-tap']);
  });

  it('raises iterativeStatusNameInvalid, a warning, for a blank or shared name', () => {
    const { issues } = world((lib) => {
      lib.statuses[0].label = '  ';
      lib.statuses.push({ id: 'cracked', label: ' brittle ' });
    });
    assert.deepEqual(tags(issues), [
      'iterativeStatusNameInvalid@status:molten',
      'iterativeStatusNameInvalid@status:brittle',
      'iterativeStatusNameInvalid@status:cracked',
    ]);
    assert.ok(issues.every((issue) => issue.severity === 'warning'));
    assert.equal(issues[1].entityName, 'Brittle');
  });

  it('raises iterativeInvalidEntry for a malformed status, entry or list', () => {
    const cases = [
      [(lib) => (lib.statuses[0].maxStacks = 0), 'status:molten'],
      [(lib) => (lib.statuses = { molten: true }), 'status:null'],
      [(lib) => (lib.everySession[0].op = 'apply'), 'everySession:cool'],
      [(lib) => (lib.everySession = 'cool'), 'everySession:null'],
    ];
    for (const [edit, where] of cases) {
      assert.ok(tags(world(edit).issues).includes(`iterativeInvalidEntry@${where}`), where);
    }
  });

  it('judges an every-session entry: its rules, target and amount', () => {
    const codes = (edit) => tags(world(edit).issues);
    assert.deepEqual(
      codes((lib) => (lib.everySession[0].when.rules = [{ source: 'status', statusIds: [] }])),
      ['iterativeInvalidRule@everySession:cool']
    );
    assert.deepEqual(
      codes((lib) => (lib.everySession[0].target = { kind: 'counter', counterId: 'gone' })),
      ['iterativeUnknownCounter@everySession:cool']
    );
    assert.deepEqual(
      codes((lib) => (lib.everySession[1].amount = '@counter.gone')),
      [
        'iterativeUnknownCounter@everySession:flare',
        'iterativeUnknownCounter@recipe:r-stoke',
        'iterativeUnknownCounter@recipe:r-tap',
      ]
    );
    assert.deepEqual(
      codes((lib) => (lib.everySession[1].amount = '@check.value')),
      ['iterativeInvalidExpression@everySession:flare'],
      'a check never reaches an every-session effect'
    );
    assert.deepEqual(
      codes((lib) => (lib.everySession[1].amount = '1d1x')),
      ['iterativeExplodeUnbounded@everySession:flare']
    );
  });

  it('judges a Status Duration under the duration profile, a blank one never', () => {
    const codes = (amount) =>
      tags(
        world((lib) => {
          lib.actions[1].effects.push(applies('molten', amount));
        }).issues
      );
    assert.deepEqual(codes('1d4 + @counter.heat'), []);
    assert.deepEqual(codes('1d4 +'), ['iterativeInvalidExpression@action:tap']);
    assert.deepEqual(codes('@counter.gone'), [
      'iterativeUnknownCounter@action:tap',
      'iterativeUnknownCounter@recipe:r-tap',
    ]);
    assert.deepEqual(codes('@check.value'), ['iterativeCheckFactWithoutCheck@action:tap']);
  });

  it('reads a tracked every-session target’s amount against the recipe’s counters', () => {
    const recipeCodes = (amount, counterId = 'heat') =>
      tags(
        world((lib) => {
          lib.everySession[1] = everySession('flare', {
            amount,
            target: { kind: 'counter', counterId },
          });
        }).issues
      );
    assert.deepEqual(recipeCodes('@counter.ember'), [
      'iterativeUnknownCounter@recipe:r-stoke',
      'iterativeUnknownCounter@recipe:r-tap',
    ]);
    assert.deepEqual(recipeCodes('@counter.ember', 'ember'), [], 'an untracked target is skipped');
    const unset = world(
      (lib) => (lib.everySession[1].amount = '@max.heat'),
      [{ ...STOKER, iterative: { ...STOKER.iterative, counters: [{ counterId: 'heat' }] } }]
    );
    assert.deepEqual(tags(unset.issues), []);
    const noMax = world(
      (lib) => {
        lib.counters[0].limit = 'none';
        lib.everySession[1].amount = '@max.heat';
      },
      [STOKER]
    );
    assert.deepEqual(tags(noMax.issues), ['iterativeExpressionBoundUnset@recipe:r-stoke']);
  });
});

describe('which status and every-session issues refuse a new start', () => {
  /** `edit` with the cool effect no longer testing molten, so only actions reach a status. */
  const actionsOnly = (edit) => (lib) => {
    lib.everySession[0].when = { rules: [heatAt(1)] };
    edit(lib);
  };

  it('blocks only the recipe that reaches a broken status', () => {
    const broken = world(actionsOnly((lib) => (lib.statuses[0].maxStacks = 0)));
    assert.deepEqual(blockersOf(broken, STOKER), ['iterativeInvalidEntry@status:molten']);
    assert.deepEqual(blockersOf(broken, TAPPER), [], 'tap never reaches molten');
  });

  it('reaches a status through a step rule or any every-session entry', () => {
    const stepped = recipe(['tap'], { failure: [statusRule('brittle')] });
    const broken = world((lib) => (lib.statuses[1].maxStacks = -1), [stepped, TAPPER]);
    assert.deepEqual(blockersOf(broken, stepped), ['iterativeInvalidEntry@status:brittle']);
    assert.deepEqual(blockersOf(broken, TAPPER), []);
    const tested = world((lib) => (lib.statuses[0].maxStacks = 0));
    assert.deepEqual(blockersOf(tested, TAPPER), ['iterativeInvalidEntry@status:molten']);
  });

  it('blocks every recipe that reaches any status while the list is kept as authored', () => {
    const kept = world(actionsOnly((lib) => (lib.statuses = 'molten')));
    assert.deepEqual(blockersOf(kept, STOKER), [
      'iterativeUnknownStatus@action:stoke',
      'iterativeInvalidEntry@status:null',
    ]);
    assert.deepEqual(blockersOf(kept, TAPPER), []);
  });

  it('blocks every start on an every-session issue phase 7 refuses on', () => {
    const cases = [
      (lib) => (lib.everySession[1].amount = '@check.value'),
      (lib) => (lib.everySession[1].amount = '1d1x'),
      (lib) => (lib.everySession[0].op = 'apply'),
      (lib) => (lib.everySession = 'cool'),
      (lib) =>
        (lib.everySession[0].when.rules = [{ source: 'status', op: 'no', statusIds: ['molten'] }]),
      (lib) => (lib.everySession[0].when.rules = [statusRule('ghost')]),
    ];
    for (const edit of cases) {
      const blocked = world(edit);
      const raised = tags(blocked.issues).join(', ');
      assert.equal(blockersOf(blocked, TAPPER).length, 1, raised);
      assert.equal(blockersOf(blocked, STOKER).length, 1, raised);
    }
  });

  it('never blocks on an every-session target naming no library counter', () => {
    const cut = world((lib) => {
      lib.counters.splice(1, 1);
      lib.everySession[0].target.counterId = 'ember';
    });
    assert.deepEqual(tags(cut.issues), ['iterativeUnknownCounter@everySession:cool']);
    assert.equal(cut.issues[0].severity, 'critical');
    assert.deepEqual(blockersOf(cut, STOKER), []);
    assert.deepEqual(blockersOf(cut, TAPPER), []);
  });

  it('never blocks on iterativeStatusNameInvalid', () => {
    const named = world((lib) => (lib.statuses[0].label = ''));
    assert.deepEqual(tags(named.issues), ['iterativeStatusNameInvalid@status:molten']);
    assert.deepEqual(blockersOf(named, STOKER), []);
  });
});

describe('QE gaps: what a status reaches, and what an every-session list refuses (#3016)', () => {
  const brittleBroken = (lib) => (lib.statuses[1].maxStacks = 0);
  const BRITTLE = ['iterativeInvalidEntry@status:brittle'];

  it('reaches a status through an availability rule alone', () => {
    const w = world((lib) => {
      brittleBroken(lib);
      lib.actions[1].availability.rules = [statusRule('brittle')];
    });
    assert.deepEqual(blockersOf(w, TAPPER), BRITTLE);
  });

  it('reaches a status through an effect’s own rule alone', () => {
    const w = world((lib) => {
      brittleBroken(lib);
      lib.actions[1].effects[0].when = { combine: 'all', rules: [statusRule('brittle')] };
    });
    assert.deepEqual(blockersOf(w, TAPPER), BRITTLE);
  });

  it('reaches a status through a success rule, and through a Produced when rule', () => {
    const viaSuccess = {
      ...recipe(['tap'], { success: [heatAt(10), statusRule('brittle')] }),
      id: 'r-success',
    };
    const viaProduced = {
      ...recipe(['tap']),
      id: 'r-produced',
      resultGroups: [
        {
          id: 'g',
          name: 'Blade',
          results: [],
          producedWhen: [{ end: 'success', rules: [statusRule('brittle')] }],
        },
      ],
    };
    const w = world(brittleBroken, [viaSuccess, viaProduced, TAPPER]);
    assert.deepEqual(blockersOf(w, viaSuccess), BRITTLE, 'success rule');
    assert.deepEqual(blockersOf(w, viaProduced), BRITTLE, 'Produced when rule');
    assert.deepEqual(blockersOf(w, TAPPER), [], 'a recipe that reaches neither is not blocked');
  });

  it('raises iterativeUnknownStatus for a remove effect naming a missing status', () => {
    const { issues } = world((lib) => {
      lib.actions[1].effects.push({
        id: 'drop',
        target: { kind: 'status', statusId: 'ghost' },
        op: 'remove',
        amount: '',
      });
    });
    assert.deepEqual(tags(issues), ['iterativeUnknownStatus@action:tap']);
  });

  it('refuses every start for a repeated every-session id', () => {
    const w = world((lib) => {
      lib.everySession.push(everySession('cool', { amount: '2' }));
    });
    const blocked = 'iterativeInvalidEntry@everySession:cool';
    assert.ok(tags(w.issues).includes(blocked), tags(w.issues).join(', '));
    assert.ok(blockersOf(w, TAPPER).includes(blocked), 'a recipe that reaches no status');
    assert.ok(blockersOf(w, STOKER).includes(blocked), 'a recipe that reaches one');
  });

  it('raises iterativeExpressionBoundUnset for an every-session read of an unset target', () => {
    const read = (lib) => (lib.everySession[1].amount = '@target.heat');
    assert.deepEqual(tags(world(read, [STOKER]).issues), [], 'the recipe sets a target');
    const noTarget = {
      ...STOKER,
      iterative: { ...STOKER.iterative, counters: [{ counterId: 'heat', start: 2 }] },
    };
    assert.deepEqual(tags(world(read, [noTarget]).issues), [
      'iterativeExpressionBoundUnset@recipe:r-stoke',
    ]);
  });
});

describe('an @status read reaches its status (#3016 P2)', () => {
  /** brittle broken, and neither stoke nor cool naming it, so only `edit`'s read reaches brittle. */
  const readsBrittle = (edit) => (lib) => {
    lib.statuses[1].maxStacks = 0;
    lib.everySession[0].when = { rules: [heatAt(1)] };
    lib.actions[0].availability.rules = [];
    lib.actions[0].effects = [applies('molten')];
    edit(lib);
  };
  const adjustment = (amount, extra = {}) => ({
    id: 'quick',
    name: 'Quick',
    op: 'add',
    target: 'increase',
    from: { kind: 'action', actionId: 'tap' },
    amount,
    ...extra,
  });
  const BRITTLE = ['iterativeInvalidEntry@status:brittle'];
  const TAP_READS = [
    [
      'a cost',
      (lib) => {
        lib.actions[1].costs.push({ id: 'pay', counterId: 'heat', amount: '@status.brittle' });
      },
    ],
    ['an effect', (lib) => (lib.actions[1].effects[0].amount = '1 + @status.brittle')],
    [
      'a Status Duration',
      (lib) => {
        lib.actions[1].effects.push(applies('molten', '@status.brittle'));
      },
    ],
  ];

  for (const [where, edit] of TAP_READS) {
    it(`blocks the recipe whose action reads it in ${where}`, () => {
      const w = world(readsBrittle(edit));
      assert.deepEqual(tags(w.issues), BRITTLE);
      assert.deepEqual(blockersOf(w, TAPPER), BRITTLE);
      assert.deepEqual(blockersOf(w, STOKER), [], 'stoke never reaches brittle');
    });
  }

  it('blocks the recipe carrying a Modifier whose amount reads it', () => {
    for (const extra of [{}, { target: 'cost', counterId: 'heat' }]) {
      const w = world(
        readsBrittle((lib) => {
          lib.actions[1].costs.push({ id: 'pay', counterId: 'heat', amount: '1' });
          lib.actionAdjustments = [adjustment('@status.brittle', extra)];
        })
      );
      assert.deepEqual(tags(w.issues), BRITTLE, JSON.stringify(extra));
      assert.deepEqual(blockersOf(w, TAPPER), BRITTLE, JSON.stringify(extra));
      assert.deepEqual(blockersOf(w, STOKER), [], 'stoke carries no Modifier');
    }
  });

  it('counts a Modifier reaching only through a case-variant category as carried', () => {
    const w = world(
      readsBrittle((lib) => {
        lib.actions[1].categories = ['smithing'];
        lib.actions[1].costs.push({ id: 'pay', counterId: 'heat', amount: '1' });
        lib.actionAdjustments = [
          adjustment('@status.brittle', { from: { kind: 'category', category: 'Smithing' } }),
        ];
      })
    );
    assert.deepEqual(blockersOf(w, TAPPER), BRITTLE);
    assert.deepEqual(blockersOf(w, STOKER), [], 'stoke files no category');
  });

  it('blocks every recipe when an every-session amount reads it', () => {
    const w = world(readsBrittle((lib) => (lib.everySession[1].amount = '@status.brittle')));
    assert.deepEqual(tags(w.issues), BRITTLE);
    assert.deepEqual(blockersOf(w, TAPPER), BRITTLE);
    assert.deepEqual(blockersOf(w, STOKER), BRITTLE);
  });

  it('raises iterativeUnknownStatus for an amount reading a missing status', () => {
    const tap = world((lib) => (lib.actions[1].effects[0].amount = '@status.ghost'));
    assert.deepEqual(tags(tap.issues), ['iterativeUnknownStatus@action:tap']);
    assert.deepEqual(blockersOf(tap, TAPPER), ['iterativeUnknownStatus@action:tap']);
    const every = world((lib) => (lib.everySession[1].amount = '@status.ghost'));
    assert.deepEqual(tags(every.issues), ['iterativeUnknownStatus@everySession:flare']);
    assert.equal(blockersOf(every, TAPPER).length, 1);
  });

  it('raises iterativeUnknownStatus for a Modifier amount reading a missing status', () => {
    const w = world((lib) => (lib.actionAdjustments = [adjustment('@status.ghost')]));
    const unknown = ['iterativeUnknownStatus@actionAdjustment:quick'];
    assert.deepEqual(tags(w.issues), unknown);
    assert.deepEqual(blockersOf(w, TAPPER), unknown);
    assert.deepEqual(blockersOf(w, STOKER), [], 'stoke carries no Modifier');
  });
});
