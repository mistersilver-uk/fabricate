/**
 * The E4 x E5 cross (#3016, #3017, conventions 7 and 14): an Every-session Effect's `when.rules`
 * judge a circumstance rule as an action's do, and a status rule and a circumstance rule share
 * one rule list. Owned by whichever merged second, which is the circumstance model.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { evaluateCounterRule } = await import('../src/systems/iterative/counterRule.js');
const { evaluateIterativeReadiness, iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');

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
