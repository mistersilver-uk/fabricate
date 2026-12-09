/** Pins readiness and preflight to the same validity rules, and preflight's observable fault order. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { state } from './helpers/iterativeAttemptFixtures.js';
import { KINDLED, KINDLED_TIE, kindledOwned } from './helpers/kindledAdjustments.js';

installFoundryEnv();

const { iterativeStepsOf } = await import('../src/models/iterativeStepConfig.js');
const { ITERATIVE_LIBRARY_VERSION } = await import('../src/systems/normalize/iterativeLibrary.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');
const { iterativeTermsEntry } = await import('../src/systems/iterative/iterativeTerms.js');
const { limitFault, nullNumberFault, preflightAttempt, stepOf } =
  await import('../src/systems/iterative/preflightAttempt.js');

const HEAT_AT_TEN = { source: 'counter', counterId: 'heat', op: '>=', value: 10 };
const heatRule = (counterId, value = 1) => ({ source: 'counter', counterId, op: '>=', value });
const BAD = Object.freeze({
  source: { source: 'nope' },
  counterId: { source: 'counter', counterId: 7, op: '>=', value: 1 },
  op: { source: 'counter', counterId: 'heat', op: 'bogus', value: 1 },
  actionIds: { source: 'previousAction', actionIds: 'x' },
  rule: null,
});
/** An adjustment Kindled owns; `owned` lists it with Kindled in the library. */
const ADJUSTMENT = kindledOwned({ id: 'adj', name: 'Adj', op: 'add', target: 'cost', amount: '1' });
const BAD_WHILE = Object.freeze({ combine: 'all', rules: [KINDLED_TIE, BAD.op] });
const owned = (w, ...adjustments) => {
  w.statuses = [KINDLED];
  w.adjustments = adjustments;
};

/** A world that raises no readiness issue and that preflight accepts; `edit` mutates a copy. */
const baseWorld = () => ({
  counters: [
    { id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 },
    { id: 'ember', label: 'Ember', limit: 'none' },
  ],
  action: {
    id: 'stoke',
    label: 'Stoke',
    categories: [],
    check: 'none',
    availability: { combine: 'all', rules: [] },
    costs: [],
    effects: [],
  },
  instances: [{ counterId: 'heat', start: 2, target: 12 }],
  step: {
    actions: { mode: 'only', actionIds: ['stoke'] },
    hiddenCounterIds: [],
    lockedCounterIds: [],
    success: [HEAT_AT_TEN],
    failure: [],
  },
  resultGroups: [
    { id: 'g-win', name: 'Win', results: [], producedWhen: [{ end: 'success' }] },
    {
      id: 'g-slag',
      name: 'Slag',
      role: 'failure',
      results: [],
      producedWhen: [{ end: 'failure' }],
    },
  ],
  adjustments: [],
  statuses: undefined,
});

function build(edit = () => {}) {
  const world = baseWorld();
  edit(world);
  const library = {
    version: ITERATIVE_LIBRARY_VERSION,
    counters: world.counters,
    actions: [world.action],
    ...(world.adjustments.length > 0 && { actionAdjustments: world.adjustments }),
    ...(world.statuses && { statuses: world.statuses }),
  };
  const system = {
    id: 'sys-it',
    name: 'Forge',
    resolutionMode: 'iterative',
    features: {},
    craftingCheck: { routed: {} },
    iterative: library,
  };
  const recipe = {
    id: 'r-blade',
    name: 'Blade',
    craftingSystemId: 'sys-it',
    iterative: { counters: world.instances, step: world.step },
    resultGroups: world.resultGroups,
  };
  const stepTerms = {
    version: ITERATIVE_LIBRARY_VERSION,
    counters: world.counters,
    instances: world.instances,
    step: world.step,
    resultGroups: iterativeStepsOf(recipe)[0].resultGroups,
    ...(world.adjustments.length > 0 && { actionAdjustments: world.adjustments }),
  };
  return { world, system, recipe, stepTerms };
}

const issuesOf = (edit) => {
  const { system, recipe } = build(edit);
  return evaluateIterativeReadiness(system, [recipe]);
};
const codesOf = (edit) => issuesOf(edit).map((issue) => issue.code);

const refusalOf = (edit) => {
  const { world, stepTerms } = build(edit);
  return preflightAttempt({ state: state(), action: world.action, stepTerms });
};
const detailOf = (edit) => {
  const result = refusalOf(edit);
  assert.equal(result.ok, false, 'preflight refuses');
  assert.equal(result.reason, 'invalid-entry');
  return result.detail;
};
const refused = (edit) => {
  const result = refusalOf(edit);
  assert.equal(result.ok, false, 'preflight refuses');
  return result;
};

const onRecipe = (counterId) => ({
  entityKind: 'recipe',
  entityId: 'r-blade',
  stepIndex: null,
  counterId,
});
const onLibrary = (entityKind, entityId) => ({ kind: 'system', entityKind, entityId });

function assertRaised(edit, code, scope) {
  const issues = issuesOf(edit).filter((issue) => issue.code === code);
  const hit = issues.some((issue) =>
    Object.entries(scope).every(([key, value]) => issue[key] === value)
  );
  assert.ok(hit, `${code} on ${JSON.stringify(scope)}; got ${JSON.stringify(issues)}`);
}

it('baseline: the world raises nothing and preflight accepts it', () => {
  assert.deepEqual(
    codesOf(() => {}),
    []
  );
  assert.equal(refusalOf(() => {}).ok, true);
});

describe('preflight detail order', () => {
  it('a bad enum with a bad step config reports the action', () => {
    const detail = detailOf((w) => {
      w.action.check = 'sometimes';
      w.step.actions = 'all';
    });
    assert.deepEqual(detail, { entryId: 'stoke', kind: 'action' });
  });

  it('a good enum, a bad step config and non-list costs report the step', () => {
    const detail = detailOf((w) => {
      w.step.actions = 'all';
      w.action.costs = 'free';
    });
    assert.deepEqual(detail, { entryId: null, kind: 'step' });
  });

  it('faulty rules in an effect when and step success report the success fault', () => {
    const detail = detailOf((w) => {
      w.step.success = [BAD.counterId];
      w.action.effects = [effectWhen([BAD.actionIds])];
    });
    assert.deepEqual(detail, { entryId: null, kind: 'rule', fault: 'counterId' });
  });

  it('unknown counters in an effect when and step success report the success counter', () => {
    const result = refused((w) => {
      w.step.success = [heatRule('ghostS')];
      w.action.effects = [effectWhen([heatRule('ghostE')])];
    });
    assert.deepEqual([result.reason, result.detail], ['unknown-counter', { counterId: 'ghostS' }]);
  });
});

function effectWhen(rules, targetCounterId = 'heat') {
  return {
    id: 'eff',
    when: { combine: 'all', rules },
    target: { kind: 'counter', counterId: targetCounterId },
    op: 'add',
    amount: '1',
  };
}

describe('rule-list interleave', () => {
  const slots = {
    availability: (w, rule) => (w.action.availability.rules = [rule]),
    success: (w, rule) => (w.step.success = [rule]),
    failure: (w, rule) => (w.step.failure = [rule]),
    effect: (w, rule) => (w.action.effects = [effectWhen([rule])]),
    routing: (w, rule) => (w.resultGroups[0].producedWhen = [{ end: 'success', rules: [rule] }]),
  };
  const ORDER = ['availability', 'success', 'failure', 'effect', 'routing'];
  const FAULTS = ['source', 'counterId', 'op', 'actionIds', 'rule'];

  for (let index = 0; index < ORDER.length - 1; index += 1) {
    const [winner, loser] = [ORDER[index], ORDER[index + 1]];
    it(`a faulty ${winner} rule beats a faulty ${loser} rule`, () => {
      const detail = detailOf((w) => {
        slots[winner](w, BAD[FAULTS[index]]);
        slots[loser](w, BAD[FAULTS[index + 1]]);
      });
      assert.deepEqual(detail, { entryId: null, kind: 'rule', fault: FAULTS[index] });
    });

    it(`an unknown counter in ${winner} beats one in ${loser}`, () => {
      const result = refused((w) => {
        slots[winner](w, heatRule(`ghost${winner}`));
        slots[loser](w, heatRule(`ghost${loser}`));
      });
      assert.deepEqual(
        [result.reason, result.detail],
        ['unknown-counter', { counterId: `ghost${winner}` }]
      );
    });
  }

  it('a routing line rule alone is caught for its fault and its counter', () => {
    const detail = detailOf((w) => slots.routing(w, BAD.op));
    assert.deepEqual(detail, { entryId: null, kind: 'rule', fault: 'op' });
    const result = refused((w) => slots.routing(w, heatRule('ghostRouting')));
    assert.deepEqual(result.detail, { counterId: 'ghostRouting' });
  });

  it('a cost counter beats an effect target and a rule', () => {
    const result = refused((w) => {
      w.action.costs = [{ id: 'c', counterId: 'ghostCost', amount: '1' }];
      w.action.effects = [effectWhen([heatRule('ghostRule')], 'ghostTarget')];
    });
    assert.deepEqual(result.detail, { counterId: 'ghostCost' });
  });
});

const STEP_SCOPE = { entityKind: 'recipe', entityId: 'r-blade', stepIndex: null };
const ACTION_DETAIL = { entryId: 'stoke', kind: 'action' };
const STEP_DETAIL = { entryId: null, kind: 'step' };
const HEAT_INSTANCE = { entryId: 'heat', kind: 'instance' };
const HEAT_COUNTER = { entryId: 'heat', kind: 'counter' };
const ADJUSTMENT_DETAIL = { entryId: 'adj', kind: 'actionAdjustment' };
const ON_STOKE = onLibrary('action', 'stoke');
const ON_HEAT_INSTANCE = onRecipe('heat');

const PARITY = [
  [
    'action check',
    (w) => (w.action.check = 'sometimes'),
    'iterativeInvalidEntry',
    ON_STOKE,
    ACTION_DETAIL,
  ],
  [
    'availability combine',
    (w) => (w.action.availability.combine = 'maybe'),
    'iterativeInvalidEntry',
    ON_STOKE,
    ACTION_DETAIL,
  ],
  [
    'step actions',
    (w) => (w.step.actions = 'all'),
    'iterativeInvalidEntry',
    STEP_SCOPE,
    STEP_DETAIL,
  ],
  [
    'step actions mode',
    (w) => (w.step.actions.mode = 'some'),
    'iterativeInvalidEntry',
    STEP_SCOPE,
    STEP_DETAIL,
  ],
  [
    'hiddenCounterIds',
    (w) => (w.step.hiddenCounterIds = 'heat'),
    'iterativeInvalidEntry',
    STEP_SCOPE,
    STEP_DETAIL,
  ],
  ...['start', 'startFormula', 'target', 'min', 'max'].map((key) => [
    `instance ${key} null`,
    (w) => (w.instances[0][key] = null),
    'iterativeInvalidNumber',
    ON_HEAT_INSTANCE,
    HEAT_INSTANCE,
  ]),
  [
    'used counter min null',
    (w) => (w.counters[0].min = null),
    'iterativeInvalidNumber',
    onLibrary('counter', 'heat'),
    HEAT_COUNTER,
  ],
  [
    'used counter max null',
    (w) => (w.counters[0].max = null),
    'iterativeInvalidNumber',
    onLibrary('counter', 'heat'),
    HEAT_COUNTER,
  ],
  [
    'adjustment op',
    (w) => owned(w, { ...ADJUSTMENT, op: 'halve' }),
    'iterativeInvalidAdjustment',
    onLibrary('actionAdjustment', 'adj'),
    ADJUSTMENT_DETAIL,
  ],
  [
    'adjustment While rule',
    (w) => owned(w, { ...ADJUSTMENT, when: BAD_WHILE }),
    'iterativeInvalidAdjustment',
    onLibrary('actionAdjustment', 'adj'),
    ADJUSTMENT_DETAIL,
  ],
];

describe('readiness and preflight agree on malformed input', () => {
  for (const [name, edit, code, scope, detail] of PARITY) {
    it(`${name}: ${code} and an invalid-entry refusal with its detail`, () => {
      assertRaised(edit, code, scope);
      assert.deepEqual(detailOf(edit), detail);
    });
  }

  it('a malformed While rule yields only iterativeInvalidAdjustment', () => {
    const edit = (w) => owned(w, { ...ADJUSTMENT, when: BAD_WHILE });
    assert.deepEqual(codesOf(edit), ['iterativeInvalidAdjustment']);
  });

  it('an adjustment whose While rules are not a list is owned by no status, so both ignore it', () => {
    const edit = (w) => owned(w, { ...ADJUSTMENT, when: { combine: 'all', rules: 'x' } });
    assert.deepEqual(codesOf(edit), []);
    assert.equal(refusalOf(edit).ok, true);
  });

  it('a non-array when.rules is refused on both sides', () => {
    const edit = (w) => (w.action.availability.rules = 'x');
    assertRaised(edit, 'iterativeInvalidEntry', ON_STOKE);
    assert.deepEqual(detailOf(edit), ACTION_DETAIL);
  });
});

describe('readiness collapse and detail shapes', () => {
  it('a bad enum with non-list costs gives one invalid-entry on the action', () => {
    const edit = (w) => {
      w.action.check = 'sometimes';
      w.action.costs = 'free';
    };
    const entries = issuesOf(edit).filter((issue) => issue.code === 'iterativeInvalidEntry');
    assert.equal(entries.length, 1);
    assert.equal(entries[0].entityKind, 'action');
    assert.equal(entries[0].entityId, 'stoke');
  });

  it('a bad enum with a valid step and non-list costs reports the action', () => {
    const detail = detailOf((w) => {
      w.action.check = 'sometimes';
      w.action.costs = 'free';
    });
    assert.deepEqual(detail, ACTION_DETAIL);
  });

  it('an action with no id reports entryId null', () => {
    const { world, stepTerms } = build();
    const action = { ...world.action, id: undefined, check: 'sometimes' };
    const result = preflightAttempt({ state: state(), action, stepTerms });
    assert.deepEqual(result.detail, { entryId: null, kind: 'action' });
  });

  it('a null instance and a null used counter report the instance', () => {
    const detail = detailOf((w) => {
      w.instances[0].start = null;
      w.counters[0].min = null;
    });
    assert.deepEqual(detail, HEAT_INSTANCE);
  });

  it('a null adjustment entry is owned by no status, so preflight ignores it', () => {
    const { world, stepTerms } = build();
    const library = { ...stepTerms, actionAdjustments: [null] };
    const result = preflightAttempt({ state: state(), action: world.action, stepTerms: library });
    assert.equal(result.ok, true);
  });

  it('nullNumberFault, limitFault and stepOf accept an absent or empty library', () => {
    for (const library of [undefined, null, {}]) {
      assert.equal(nullNumberFault(library), null);
      assert.equal(limitFault(library), null);
      assert.doesNotThrow(() => stepOf(library));
    }
    assert.equal(stepOf(undefined).actions.mode, 'all');
  });
});

describe('null-number scope', () => {
  it('an unused counter with min null is refused only by readiness', () => {
    const edit = (w) => (w.counters[1].min = null);
    assertRaised(edit, 'iterativeInvalidNumber', onLibrary('counter', 'ember'));
    assert.equal(refusalOf(edit).ok, true);
  });

  it('an absent min is valid on both sides', () => {
    const edit = (w) => {
      w.instances[0].min = undefined;
      w.counters[0].min = undefined;
    };
    assert.ok(!codesOf(edit).includes('iterativeInvalidNumber'));
    assert.equal(refusalOf(edit).ok, true);
  });
});

describe('step config and circumstance allow-list', () => {
  const circumstanceIssue = (circumstances) =>
    issuesOf((w) => (w.step.circumstances = circumstances));

  it('no list is valid, also when null', () => {
    for (const circumstances of [undefined, null, { mode: 'all' }]) {
      assert.deepEqual(circumstanceIssue(circumstances), []);
    }
  });

  it('an unreadable list is iterativeInvalidEntry on the step', () => {
    for (const circumstances of [
      'all',
      [],
      { mode: 'only', circumstanceIds: 'good' },
      { mode: 'only', circumstanceIds: [1] },
    ]) {
      const issues = circumstanceIssue(circumstances);
      assert.deepEqual(
        issues.map((issue) => [issue.code, issue.stepIndex]),
        [['iterativeInvalidEntry', null]],
        JSON.stringify(circumstances)
      );
    }
  });

  it('a bad circumstance list does not refuse in preflight', () => {
    assert.equal(refusalOf((w) => (w.step.circumstances = 'all')).ok, true);
  });

  it('stepConfigFault corners agree on both sides', () => {
    const valid = [
      (w) => (w.step.actions = { mode: 'all', actionIds: null }),
      (w) => (w.step.actions = { mode: 'all' }),
    ];
    for (const edit of valid) {
      assert.ok(!codesOf(edit).includes('iterativeInvalidEntry'));
      assert.equal(refusalOf(edit).ok, true);
    }
    const noIds = (w) => (w.step.actions = { mode: 'only' });
    assert.ok(!codesOf(noIds).includes('iterativeInvalidEntry'));
    const invalid = [
      (w) => (w.step.hiddenCounterIds = ['']),
      (w) => (w.step.hiddenCounterIds = [1]),
      (w) => (w.step.lockedCounterIds = [1]),
      (w) => (w.step.actions = null),
      (w) => (w.step.actions = []),
    ];
    for (const edit of invalid) {
      assertRaised(edit, 'iterativeInvalidEntry', STEP_SCOPE);
      assert.deepEqual(detailOf(edit), STEP_DETAIL);
    }
  });

  it('preflight with no step stays valid', () => {
    const { world, stepTerms } = build();
    const { step: _step, ...library } = stepTerms;
    const action = { ...world.action };
    assert.equal(preflightAttempt({ state: state(), action, stepTerms: library }).ok, true);
  });
});

describe('terms snapshot', () => {
  const termsOf = (edit) => {
    const { system, recipe } = build(edit);
    return iterativeTermsEntry(recipe, system).iterative;
  };
  const counterIds = (terms) => terms.counters.map((entry) => entry.id);
  const unmatched = { kind: 'action', actionId: 'nothing' };

  it('does not carry an unmatched adjustment with a malformed While rule, and preflight refuses it', () => {
    const edit = (w) => owned(w, { ...ADJUSTMENT, from: unmatched, when: BAD_WHILE });
    assert.equal(termsOf(edit).actionAdjustments, undefined);
    assert.deepEqual(detailOf(edit), ADJUSTMENT_DETAIL);
  });

  it('carries an unmatched adjustment with a bad op', () => {
    const edit = (w) => owned(w, { ...ADJUSTMENT, from: unmatched, op: 'halve' });
    assert.deepEqual(
      termsOf(edit).actionAdjustments.map((entry) => entry.id),
      ['adj']
    );
  });

  it('carries a counter named only by an availability rule', () => {
    const terms = termsOf((w) => (w.action.availability.rules = [heatRule('ember')]));
    assert.deepEqual(terms.counters, build().world.counters);
  });

  it('carries a counter named only by an effect when', () => {
    const terms = termsOf((w) => (w.action.effects = [effectWhen([heatRule('ember')])]));
    assert.deepEqual(terms.counters, build().world.counters);
  });

  it('carries a counter named only by a step success rule as the terms read it today', () => {
    const terms = termsOf((w) => (w.step.success = [heatRule('ember')]));
    assert.deepEqual(counterIds(terms), ['heat']);
  });

  it('excludes an unused counter', () => {
    assert.deepEqual(counterIds(termsOf(() => {})), ['heat']);
  });

  it('does not throw on null rule and effect entries', () => {
    const edit = (w) => {
      w.action.availability.rules = [null];
      w.action.effects = [null];
    };
    assert.deepEqual(counterIds(termsOf(edit)), ['heat']);
  });
});

describe('workpiece-status reach', () => {
  const brokenStatus = { id: 'molten', label: 'Molten', maxStacks: 0 };
  const statusRule = { source: 'status', op: 'in', statusIds: ['molten'] };

  it('does not block a recipe whose steps allow no action naming the broken status', () => {
    for (const where of ['availability', 'effect']) {
      const { system, recipe } = build((w) => {
        w.statuses = [brokenStatus];
        w.action = { ...w.action, id: 'unlisted' };
        if (where === 'availability') w.action.availability.rules = [statusRule];
        else w.action.effects = [effectWhen([statusRule])];
      });
      const issues = evaluateIterativeReadiness(system, [recipe]);
      assert.ok(
        issues.some((i) => i.entityKind === 'status' && i.code === 'iterativeInvalidEntry')
      );
      const blocking = iterativeStartBlockers(issues, recipe, system);
      assert.deepEqual(
        blocking.filter((i) => i.entityKind === 'status'),
        [],
        where
      );
    }
  });

  it('blocks a recipe whose allowed action names the broken status', () => {
    for (const where of ['availability', 'effect']) {
      const { system, recipe } = build((w) => {
        w.statuses = [brokenStatus];
        if (where === 'availability') w.action.availability.rules = [statusRule];
        else w.action.effects = [effectWhen([statusRule])];
      });
      const issues = evaluateIterativeReadiness(system, [recipe]);
      const blocking = iterativeStartBlockers(issues, recipe, system);
      assert.equal(blocking.filter((i) => i.entityKind === 'status').length, 1, where);
    }
  });
});
