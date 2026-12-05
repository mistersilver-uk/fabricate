/** The persisted Circumstances, step allow-list and circumstance rule (`data-models`, issue 3017). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { normalizeStepIterative } = await import('../src/models/iterativeStepConfig.js');
const { counterRuleFault, normalizeCounterRule } =
  await import('../src/systems/normalize/iterativeCounterRule.js');
const { evaluateCounterRule } = await import('../src/systems/iterative/counterRule.js');
const { ITERATIVE_LIBRARY_VERSION, normalizeIterativeLibrary } =
  await import('../src/systems/normalize/iterativeLibrary.js');
const { circumstanceEntryFault, circumstancesFault, normalizeCircumstances } =
  await import('../src/systems/normalize/iterativeCircumstances.js');

const GOOD = {
  id: 'good',
  label: 'Good',
  description: 'The forge runs hot.',
  tint: 'sage',
  range: { min: 61, max: 90 },
  next: { circumstanceId: 'poor', always: false, roll: '1d6', range: { min: 1, max: 2 } },
  checkBonus: 2,
};
const NORMAL = {
  id: 'normal',
  label: 'Normal',
  tint: null,
  range: { min: 1, max: 60 },
  next: null,
  checkBonus: 0,
};
const BLOCK = { enabled: true, startId: 'normal', roll: '1d100', list: [NORMAL, GOOD] };

const library = (circumstances) => ({
  version: ITERATIVE_LIBRARY_VERSION - 1,
  counters: [],
  actions: [],
  circumstances,
});
const entryOf = (raw) => normalizeCircumstances({ list: [{ id: 'good', ...raw }] }).list[0];
const stepWith = (circumstances) => ({ success: [], circumstances });

describe('the circumstances block', () => {
  it('reads an older library with no block, and an absent or null block, as no key', () => {
    for (const absent of [undefined, null]) {
      assert.deepEqual(normalizeIterativeLibrary(library(absent)), {
        version: ITERATIVE_LIBRARY_VERSION,
        counters: [],
        actions: [],
      });
    }
  });

  it('keeps an authored block in its fixed key order, and a second pass changes nothing', () => {
    const shuffled = { list: [{ ...GOOD, junk: 1 }, NORMAL], junk: true, ...BLOCK };
    const once = normalizeIterativeLibrary(library(shuffled)).circumstances;
    assert.deepEqual(once, BLOCK);
    assert.deepEqual(Object.keys(once), ['enabled', 'startId', 'roll', 'list']);
    assert.deepEqual(Object.keys(once.list[1]), Object.keys(GOOD));
    assert.deepEqual(normalizeCircumstances(once), once);
  });

  it('defaults an empty block to off with no start and a d100 roll', () => {
    assert.deepEqual(normalizeCircumstances({}), {
      enabled: false,
      startId: null,
      roll: '1d100',
      list: [],
    });
    assert.equal(normalizeCircumstances({ roll: '  ' }).roll, '1d100');
    assert.equal(normalizeCircumstances({ roll: ' 2d6 + 1 ' }).roll, '2d6 + 1');
  });

  it('reads a start that is not an id as no start, and a roll that is no expression as null', () => {
    assert.equal(normalizeCircumstances({ startId: 'Not an id' }).startId, null);
    for (const roll of [{}, [], null]) {
      const once = normalizeCircumstances({ roll });
      assert.equal(once.roll, null, JSON.stringify(roll));
      assert.deepEqual(normalizeCircumstances(once), once, 'a second pass keeps it null');
    }
  });

  it('keeps a non-object block, a non-boolean enabled and a non-array list whole as authored', () => {
    for (const raw of ['on', 7, [NORMAL], { enabled: 'yes', list: [] }, { list: 'normal' }]) {
      assert.notEqual(circumstancesFault(raw), null, JSON.stringify(raw));
      const kept = normalizeIterativeLibrary(library(raw)).circumstances;
      assert.deepEqual(kept, raw, JSON.stringify(raw));
    }
    assert.equal(circumstancesFault({ list: 'normal' }), 'list');
    assert.deepEqual(normalizeCircumstances({ enabled: false, list: { 0: NORMAL } }).list, {
      0: NORMAL,
    });
  });

  it('drops an entry whose id is missing, malformed or repeated, the first winning', () => {
    const list = [NORMAL, { ...GOOD, id: 'normal' }, { label: 'No id' }, { ...GOOD, id: 'Bad' }];
    assert.deepEqual(
      normalizeCircumstances({ list }).list.map((entry) => entry.label),
      ['Normal']
    );
  });
});

describe('a circumstance entry', () => {
  it('trims the label, keeps an optional description and defaults the bonus to 0', () => {
    assert.deepEqual(entryOf({ label: '  Fair  ', description: ' '.repeat(3) }), {
      id: 'good',
      label: 'Fair',
      tint: null,
      range: null,
      next: null,
      checkBonus: 0,
    });
  });

  it('keeps a bonus that is not a safe integer with its known keys, never coerced', () => {
    for (const checkBonus of ['2', 1.5, Number.MAX_SAFE_INTEGER + 1, true]) {
      const raw = { ...GOOD, checkBonus, junk: 1 };
      assert.equal(circumstanceEntryFault(raw), 'checkBonus', String(checkBonus));
      const kept = normalizeCircumstances({ list: [raw] }).list[0];
      assert.equal(kept.checkBonus, checkBonus);
      assert.ok(!Object.hasOwn(kept, 'junk'));
    }
    assert.equal(entryOf({ checkBonus: -3 }).checkBonus, -3);
  });

  it('strips a --fab-tag- prefix from the tint and reads anything else as no tint', () => {
    assert.equal(entryOf({ tint: '--fab-tag-sage' }).tint, 'sage');
    assert.equal(entryOf({ tint: ' rose ' }).tint, 'rose');
    for (const tint of ['', '--fab-tag-', 7, {}, undefined]) {
      assert.equal(entryOf({ tint }).tint, null, String(tint));
    }
  });

  it('reads a range with both ends null as no range, and one null end as open', () => {
    assert.equal(entryOf({ range: { min: null, max: null } }).range, null);
    assert.equal(entryOf({ range: {} }).range, null);
    assert.deepEqual(entryOf({ range: { min: 91 } }).range, { min: 91, max: null });
    assert.deepEqual(entryOf({ range: { max: 10, junk: 1 } }).range, { min: null, max: 10 });
  });

  it('keeps an entry whose range does not parse', () => {
    for (const range of ['1-10', { min: '1', max: 10 }, { min: 1, max: true }]) {
      const raw = { ...GOOD, range };
      assert.equal(circumstanceEntryFault(raw), 'range', JSON.stringify(range));
      assert.deepEqual(normalizeCircumstances({ list: [raw] }).list[0], raw);
    }
  });

  it('emits every key of next, defaulting always, roll and range', () => {
    assert.deepEqual(entryOf({ next: { circumstanceId: 'poor' } }).next, {
      circumstanceId: 'poor',
      always: true,
      roll: '1d100',
      range: { min: 1, max: 100 },
    });
    assert.deepEqual(entryOf({ next: { ...GOOD.next, junk: 1 } }).next, GOOD.next);
    assert.deepEqual(entryOf({ next: { circumstanceId: 'poor', range: { max: 3 } } }).next.range, {
      min: null,
      max: 3,
    });
  });

  it('keeps an entry whose next does not parse', () => {
    const faults = [
      'poor',
      { always: true },
      { circumstanceId: 'Poor' },
      { circumstanceId: 'poor', always: 'yes' },
      { circumstanceId: 'poor', range: [1, 2] },
    ];
    for (const next of faults) {
      const raw = { ...GOOD, next };
      assert.equal(circumstanceEntryFault(raw), 'next', JSON.stringify(next));
      assert.deepEqual(normalizeCircumstances({ list: [raw] }).list[0], raw);
    }
  });
});

describe('a step allow-list', () => {
  it('emits no key on an untouched step', () => {
    assert.ok(!Object.hasOwn(normalizeStepIterative({ success: [] }), 'circumstances'));
    assert.ok(!Object.hasOwn(normalizeStepIterative(stepWith(null)), 'circumstances'));
  });

  it('keeps an authored Only list that allows none', () => {
    const only = { mode: 'only', circumstanceIds: [] };
    assert.deepEqual(normalizeStepIterative(stepWith(only)).circumstances, only);
  });

  it('defaults the mode, de-duplicates the ids and drops unknown keys', () => {
    assert.deepEqual(
      normalizeStepIterative(stepWith({ circumstanceIds: ['good', 'good'], junk: 1 }))
        .circumstances,
      { mode: 'all', circumstanceIds: ['good'] }
    );
  });

  it('keeps a non-object list, an unknown mode and a list holding a non-id as authored', () => {
    assert.equal(normalizeStepIterative(stepWith('only')).circumstances, 'only');
    assert.equal(normalizeStepIterative(stepWith({ mode: 'some' })).circumstances.mode, 'some');
    const ids = ['good', 'Not an id'];
    assert.deepEqual(
      normalizeStepIterative(stepWith({ mode: 'only', circumstanceIds: ids })).circumstances,
      { mode: 'only', circumstanceIds: ids }
    );
  });

  it('rides Recipe.toJSON on an explicit step and the implicit one', () => {
    const only = { mode: 'only', circumstanceIds: ['good'] };
    const implicit = new Recipe({
      id: 'r',
      name: 'R',
      iterative: { counters: [], step: { success: [], circumstances: only } },
    }).toJSON();
    assert.deepEqual(implicit.iterative.step.circumstances, only);
    const stepped = new Recipe({
      id: 'r',
      name: 'R',
      iterative: { counters: [] },
      steps: [{ id: 's', name: 'S', iterative: { success: [], circumstances: only } }],
    }).toJSON();
    assert.deepEqual(stepped.steps[0].iterative.circumstances, only);
  });
});

describe('a circumstance rule', () => {
  const rule = (extra = {}) => ({ source: 'circumstance', circumstanceIds: ['good'], ...extra });

  it('reads an absent op as in, keeps notIn and de-duplicates the ids', () => {
    assert.deepEqual(normalizeCounterRule(rule()), rule({ op: 'in' }));
    assert.deepEqual(normalizeCounterRule(rule({ op: 'notIn', circumstanceIds: ['a', 'a'] })), {
      source: 'circumstance',
      op: 'notIn',
      circumstanceIds: ['a'],
    });
    assert.equal(counterRuleFault(rule({ op: 'notIn' })), null);
  });

  it('keeps a rule with another op, or an empty or non-id list, with its known keys', () => {
    const faults = [
      [rule({ op: '>=' }), 'op'],
      [rule({ circumstanceIds: [] }), 'circumstanceIds'],
      [rule({ circumstanceIds: ['Good'] }), 'circumstanceIds'],
      [rule({ circumstanceIds: 'good' }), 'circumstanceIds'],
    ];
    for (const [raw, fault] of faults) {
      assert.equal(counterRuleFault(raw), fault, JSON.stringify(raw));
      assert.deepEqual(normalizeCounterRule({ ...raw, junk: 1 }), raw);
    }
  });

  it('reports the id list before the op on a list rule faulting both', () => {
    for (const [source, key] of [
      ['status', 'statusIds'],
      ['circumstance', 'circumstanceIds'],
    ]) {
      assert.equal(counterRuleFault({ source, op: 'no', [key]: [] }), key, source);
    }
  });

  it('holds in when listed and notIn when not, with no circumstance reading as unlisted', () => {
    const facts = (circumstanceId) => ({ counters: new Map(), sessionCount: 0, circumstanceId });
    assert.equal(evaluateCounterRule(rule({ op: 'in' }), facts('good')), true);
    assert.equal(evaluateCounterRule(rule({ op: 'in' }), facts('poor')), false);
    assert.equal(evaluateCounterRule(rule({ op: 'notIn' }), facts('poor')), true);
    assert.equal(evaluateCounterRule(rule({ op: 'notIn' }), facts(null)), true);
    assert.equal(evaluateCounterRule(rule(), { counters: new Map(), sessionCount: 0 }), false);
  });
});

describe('beside the Action Adjustment, iterative check and Action Difficulty models', () => {
  const NOT_POOR = { source: 'circumstance', op: 'notIn', circumstanceIds: ['poor'] };

  it('keeps a circumstance rule in an Action Adjustment’s While rules', () => {
    const adjustment = {
      id: 'steady',
      name: 'Steady',
      op: 'add',
      target: 'increase',
      amount: '1',
      when: { combine: 'any', rules: [{ ...NOT_POOR, junk: 1 }] },
    };
    const normalized = normalizeIterativeLibrary({
      counters: [],
      actions: [],
      actionAdjustments: [adjustment],
    });
    assert.deepEqual(normalized.actionAdjustments[0].when, { combine: 'any', rules: [NOT_POOR] });
  });

  it('keeps the check switch and an action difficulty beside the circumstances', () => {
    const normalized = normalizeIterativeLibrary({
      counters: [],
      actions: [{ id: 'strike', label: 'Strike', check: 'roll', difficulty: { dc: 14 } }],
      check: { enabled: false, landingOutcomeId: 'hit' },
      circumstances: BLOCK,
    });
    assert.deepEqual(Object.keys(normalized).slice(-2), ['check', 'circumstances']);
    assert.deepEqual(normalized.actions[0].difficulty, { dc: 14 });
    assert.deepEqual(normalized.circumstances, BLOCK);
  });
});
