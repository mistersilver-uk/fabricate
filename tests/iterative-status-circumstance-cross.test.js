/**
 * The E4 x E5 cross (#3016, #3017, conventions 7 and 14): an Every-session Effect's `when.rules`
 * judge a circumstance rule as an action's do, a status rule and a circumstance rule share one rule
 * list, and the circumstance advance runs after the status countdown and the every-session dice.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import * as fixtures from './helpers/iterativeAttemptFixtures.js';
import { scriptedRollDie } from './helpers/scriptedRollDie.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { evaluateCounterRule } = await import('../src/systems/iterative/counterRule.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');
const { COUNTDOWN_STEPS, resolveAttempt } =
  await import('../src/systems/iterative/resolveAttempt.js');

const statusRule = (op, ...statusIds) => ({ source: 'status', op, statusIds });
const circumstanceRule = (op, ...circumstanceIds) => ({
  source: 'circumstance',
  op,
  circumstanceIds,
});

const CIRCUMSTANCES = {
  enabled: true,
  startId: 'normal',
  roll: '1d100',
  list: [
    { id: 'normal', label: 'Normal', range: { min: 1, max: 60 } },
    { id: 'good', label: 'Good', range: { min: 61, max: 100 }, checkBonus: 2 },
  ],
};

/** A library that raises nothing: one status, circumstances on, and one every-session effect. */
const library = () => ({
  counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
  actions: [
    {
      id: 'tap',
      label: 'Tap',
      check: 'none',
      availability: { rules: [] },
      costs: [],
      effects: [
        { id: 'warm', target: { kind: 'counter', counterId: 'heat' }, op: 'add', amount: '1' },
      ],
    },
  ],
  statuses: [{ id: 'molten', label: 'Molten', maxStacks: 2 }],
  circumstances: structuredClone(CIRCUMSTANCES),
  everySession: [
    {
      id: 'cool',
      when: {
        combine: 'all',
        rules: [statusRule('in', 'molten'), circumstanceRule('notIn', 'good')],
      },
      target: { kind: 'counter', counterId: 'heat' },
      op: 'subtract',
      amount: '1',
    },
  ],
});

const TAPPER = {
  id: 'r-tap',
  name: 'Blade',
  craftingSystemId: 'sys-it',
  iterative: {
    counters: [{ counterId: 'heat', start: 2, target: 12 }],
    step: {
      actions: { mode: 'only', actionIds: ['tap'] },
      success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
    },
  },
  ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
  resultGroups: [{ id: 'g', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] }],
};

function world(edit = () => {}) {
  const lib = library();
  edit(lib);
  const system = {
    id: 'sys-it',
    name: 'Forge',
    resolutionMode: 'iterative',
    features: { multiStepRecipes: true },
    craftingCheck: { routed: {} },
    iterative: normalizeIterativeLibrary(lib),
  };
  const issues = evaluateIterativeReadiness(system, [new Recipe(structuredClone(TAPPER))]);
  return { system, issues };
}

const tag = (issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`;
const tags = ({ issues }) => issues.map(tag);
const blockers = ({ system, issues }) =>
  iterativeStartBlockers(issues, new Recipe(structuredClone(TAPPER)), system).map(tag);
const setRules =
  (...rules) =>
  (lib) =>
    (lib.everySession[0].when.rules = rules);

describe('an Every-session Effect reads circumstance rules (#3016 x #3017)', () => {
  it('raises nothing for a status rule and a circumstance rule in one rule list', () => {
    const clean = world();
    assert.deepEqual(tags(clean), []);
    const [rule] = clean.system.iterative.everySession;
    assert.deepEqual(rule.when.rules, [
      statusRule('in', 'molten'),
      circumstanceRule('notIn', 'good'),
    ]);
  });

  it('raises iterativeUnknownCircumstance on the effect, and refuses every start', () => {
    const unknown = world(setRules(circumstanceRule('in', 'ghost')));
    assert.deepEqual(tags(unknown), ['iterativeUnknownCircumstance@everySession:cool']);
    assert.equal(unknown.issues[0].severity, 'critical');
    assert.deepEqual(blockers(unknown), ['iterativeUnknownCircumstance@everySession:cool']);
  });

  it('raises the while-off warning on the effect, with no refusal, while circumstances are off', () => {
    for (const enabled of [false, undefined]) {
      const off = world((lib) => {
        lib.circumstances.enabled = enabled;
        setRules(statusRule('in', 'molten'), circumstanceRule('in', 'good'))(lib);
      });
      assert.deepEqual(tags(off), ['iterativeCircumstanceRuleWhileOff@everySession:cool']);
      assert.equal(off.issues[0].severity, 'warning');
      assert.deepEqual(blockers(off), []);
    }
  });

  it('raises both codes from one list holding an unknown status and an unknown circumstance', () => {
    const both = world(setRules(statusRule('in', 'ghost'), circumstanceRule('in', 'ghost')));
    assert.deepEqual(
      tags(both).sort((left, right) => left.localeCompare(right)),
      ['iterativeUnknownCircumstance@everySession:cool', 'iterativeUnknownStatus@everySession:cool']
    );
  });

  it('judges a circumstance rule in a list that holds no status rule the same way', () => {
    const alone = world(setRules(circumstanceRule('in', 'normal', 'ghost')));
    assert.deepEqual(tags(alone), ['iterativeUnknownCircumstance@everySession:cool']);
  });
});

describe('readiness judges @status and @circumstance reads together (#3016 x #3017)', () => {
  const sorted = (found) => tags(found).sort((left, right) => left.localeCompare(right));

  it('raises both unknown codes from one every-session amount and one effect amount', () => {
    const found = world((lib) => {
      lib.everySession[0].amount = '@status.ghost + @circumstance.ghost';
      lib.actions[0].effects[0].amount = '@status.ghost + @circumstance.ghost';
    });
    assert.deepEqual(sorted(found), [
      'iterativeUnknownCircumstance@action:tap',
      'iterativeUnknownCircumstance@everySession:cool',
      'iterativeUnknownStatus@action:tap',
      'iterativeUnknownStatus@everySession:cool',
    ]);
  });

  it('reads known ids cleanly, and judges a circumstance roll reading an unknown status', () => {
    const known = world((lib) => {
      lib.everySession[0].amount = '@status.molten + @circumstance.good';
      lib.circumstances.roll = '1d100 + @status.molten';
    });
    assert.deepEqual(tags(known), []);
    const unknown = world((lib) => (lib.circumstances.roll = '1d100 + @status.ghost'));
    assert.deepEqual(
      unknown.issues.map((issue) => issue.code),
      ['iterativeCircumstanceRollInvalid']
    );
  });
});

describe('a status rule and a circumstance rule in one rule list evaluate together', () => {
  const rules = [statusRule('in', 'molten'), circumstanceRule('notIn', 'good')];
  const holdsAll = (facts) => rules.every((rule) => evaluateCounterRule(rule, facts));
  const molten = new Map([['molten', { remaining: 2, stacks: 1 }]]);

  it('holds only while the status is active and the circumstance is unlisted', () => {
    const counters = new Map();
    assert.equal(
      holdsAll({ counters, sessionCount: 1, statuses: molten, circumstanceId: 'normal' }),
      true
    );
    assert.equal(
      holdsAll({ counters, sessionCount: 1, statuses: molten, circumstanceId: 'good' }),
      false
    );
    assert.equal(
      holdsAll({ counters, sessionCount: 1, statuses: new Map(), circumstanceId: 'normal' }),
      false
    );
    assert.equal(
      holdsAll({ counters, sessionCount: 1, statuses: molten }),
      true,
      'none: notIn holds'
    );
  });
});

describe('the circumstance advance after the status countdown (#3016 x #3017)', () => {
  const applyMolten = {
    id: 'melt',
    when: { combine: 'all' },
    target: { kind: 'status', statusId: 'molten' },
    op: 'apply',
    amount: '2',
  };
  const held = (statusId, remaining) => ({ statusId, remaining, stacks: 1 });

  /** One unended Crafting Session worked in Normal (1–60; Good is 61 and up) on frozen inputs. */
  function resolved({ roll = '1d100', effects = [], statuses = [], everySession = [], ...rest }) {
    const inputs = fixtures.deepFreeze({
      state: fixtures.state({ statuses, circumstanceId: rest.circumstanceId ?? 'normal' }),
      action: fixtures.action({
        effects,
        ...(rest.availability && { availability: rest.availability }),
      }),
      stepTerms: fixtures.library({
        statuses: [
          { id: 'molten', label: 'Molten', maxStacks: 1 },
          { id: 'brittle', label: 'Brittle', maxStacks: 1 },
        ],
        everySession,
        circumstances: { ...structuredClone(CIRCUMSTANCES), roll },
        step: fixtures.step({ success: rest.success ?? [fixtures.atLeast('heat', 99)] }),
      }),
      rollData: {},
      check: null,
    });
    const die = scriptedRollDie(rest.script ?? []);
    return { result: resolveAttempt({ ...inputs, rollDie: die.rollDie }), die };
  }

  function attempt(options) {
    const { result, die } = resolved(options);
    assert.equal(result.ok, true, `refused as ${result.reason} ${JSON.stringify(result.detail)}`);
    return { ...result, die };
  }

  it('runs the status countdown, then the circumstance advance', () => {
    const names = COUNTDOWN_STEPS.map((step) => step.name);
    assert.deepEqual(names, ['countDownStatuses', 'advanceCircumstance']);
    assert.ok(Object.isFrozen(COUNTDOWN_STEPS));
  });

  it('reads @status in the circumstance roll as the session left it', () => {
    const { entry, next } = attempt({
      roll: '@status.molten * 60 + 1d10',
      effects: [applyMolten],
      script: [4],
    });
    assert.deepEqual(next.statuses, [held('molten', 2)], 'applied this session, not counted down');
    assert.deepEqual(entry.circumstance.rolls, [{ kind: 'roll', total: 64 }]);
    assert.equal(next.circumstanceId, 'good');
  });

  it('never reads a status the countdown ended this session', () => {
    const { entry, next } = attempt({
      roll: '@status.brittle * 60 + 1d10',
      statuses: [held('brittle', 1)],
      script: [4],
    });
    assert.deepEqual(entry.statusChanges, [{ ...held('brittle', 1), change: 'ended' }]);
    assert.deepEqual(entry.circumstance.rolls, [{ kind: 'roll', total: 4 }]);
    assert.equal(next.circumstanceId, 'normal');
  });

  it('draws the effect dice, then the every-session dice, then the circumstance roll', () => {
    const { entry, next, die } = attempt({
      roll: '1d100',
      effects: [fixtures.effect('stoke', 'heat', 'add', '1d6')],
      everySession: [
        {
          id: 'drift',
          when: { combine: 'all' },
          target: { kind: 'counter', counterId: 'ember' },
          op: 'add',
          amount: '1d4',
        },
      ],
      script: [5, 3, 80],
    });
    assert.deepEqual(die.requested, [6, 4, 100]);
    assert.equal(entry.everySession[0].rolled, 3);
    assert.deepEqual(entry.circumstance.rolls, [{ kind: 'roll', total: 80 }]);
    assert.equal(next.circumstanceId, 'good');
    die.assertDrained();
  });

  it('judges a status rule and a circumstance rule against the state and against the draft', () => {
    const both = [statusRule('in', 'molten'), circumstanceRule('in', 'normal')];
    const ended = attempt({ effects: [applyMolten], success: both });
    assert.equal(ended.terminal?.kind, 'success', 'the draft holds molten and Normal');
    const gated = attempt({
      statuses: [held('molten', 3)],
      availability: { combine: 'all', rules: both },
      script: [10],
    });
    assert.equal(gated.next.attemptCount, 1, 'the state holds molten and Normal');
    const refusals = [
      { statuses: [held('molten', 3)], circumstanceId: 'good' },
      { statuses: [], circumstanceId: 'normal' },
    ].map((state) => resolved({ ...state, availability: { combine: 'all', rules: both } }).result);
    for (const refused of refusals) {
      assert.equal(refused.ok, false);
      assert.equal(refused.reason, 'action-unavailable');
    }
  });

  it('reads @circumstance and a circumstance rule in an Every-session Effect as the session was worked', () => {
    const drift = (amount, rules = []) => ({
      id: 'drift',
      when: { combine: 'all', rules },
      target: { kind: 'counter', counterId: 'ember' },
      op: 'add',
      amount,
    });
    const read = attempt({
      everySession: [drift('@circumstance.normal * 5 + @circumstance.good')],
      script: [10],
    });
    assert.equal(read.entry.everySession[0].delta, 5);
    const gated = attempt({
      everySession: [drift('2', [circumstanceRule('notIn', 'normal')])],
      script: [10],
    });
    assert.deepEqual(gated.entry.everySession, [], 'skipped in Normal');
  });

  it('reads @status and @circumstance in a Status Duration as the state held them', () => {
    const { next } = attempt({
      effects: [{ ...applyMolten, amount: '@status.brittle + @circumstance.normal * 2' }],
      statuses: [held('brittle', 3)],
      script: [10],
    });
    assert.deepEqual(next.statuses, [held('brittle', 2), held('molten', 3)]);
  });

  it('reads @circumstance in the circumstance roll as the circumstance being left', () => {
    const { entry, next } = attempt({ roll: '@circumstance.normal * 60 + 1d10', script: [4] });
    assert.deepEqual(entry.circumstance.rolls, [{ kind: 'roll', total: 64 }]);
    assert.equal(next.circumstanceId, 'good');
  });
});
