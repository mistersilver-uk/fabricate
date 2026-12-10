/** The shared iterative validity rules: each fault export and the Counter Rule collectors. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { counterInstanceNumberFault, stepAllowListFault, stepConfigFault } =
  await import('../src/models/iterativeStepConfig.js');
const { actionAdjustmentEntryFault } =
  await import('../src/systems/normalize/iterativeAdjustments.js');
const { actionEnumFault, counterNumberFault } =
  await import('../src/systems/normalize/iterativeLibrary.js');
const { actionCounterRules, attemptCounterRules, stepCounterRules } =
  await import('../src/systems/normalize/iterativeRuleLists.js');

const rule = (counterId) => ({ source: 'counter', counterId, op: '>=', value: 1 });

describe('actionEnumFault', () => {
  const action = (check, combine) => ({ check, availability: { combine } });
  it('names the failing field, check first', () => {
    assert.equal(actionEnumFault(action('roll', 'all')), null);
    assert.equal(actionEnumFault(action('none', 'any')), null);
    assert.equal(actionEnumFault(action('sometimes', 'all')), 'check');
    assert.equal(actionEnumFault(action('roll', 'maybe')), 'combine');
    assert.equal(actionEnumFault(action('x', 'y')), 'check');
    assert.equal(actionEnumFault(undefined), 'check');
    assert.equal(actionEnumFault({ check: 'roll' }), 'combine');
  });
});

describe('counterNumberFault', () => {
  it('names the first null bound', () => {
    assert.equal(counterNumberFault({ min: 0, max: 5 }), null);
    assert.equal(counterNumberFault({}), null);
    assert.equal(counterNumberFault(undefined), null);
    assert.equal(counterNumberFault({ min: null, max: null }), 'min');
    assert.equal(counterNumberFault({ min: 0, max: null }), 'max');
  });
});

describe('stepAllowListFault', () => {
  it('names why a list does not parse', () => {
    assert.equal(stepAllowListFault({ mode: 'all', ids: [] }, 'ids'), null);
    assert.equal(stepAllowListFault({ mode: 'only' }, 'ids'), null);
    assert.equal(stepAllowListFault({ mode: 'only', ids: null }, 'ids'), null);
    for (const list of ['all', [], null, undefined]) {
      assert.equal(stepAllowListFault(list, 'ids'), 'list');
    }
    assert.equal(stepAllowListFault({ mode: 'some' }, 'ids'), 'mode');
    assert.equal(stepAllowListFault({ mode: 'only', ids: 'good' }, 'ids'), 'ids');
    assert.equal(stepAllowListFault({ mode: 'only', ids: [1] }, 'ids'), 'ids');
  });
});

describe('stepConfigFault', () => {
  const config = (extra = {}) => ({
    actions: { mode: 'all', actionIds: [] },
    hiddenCounterIds: [],
    lockedCounterIds: [],
    ...extra,
  });
  it('names the failing part of a step', () => {
    assert.equal(stepConfigFault(config()), null);
    assert.equal(stepConfigFault(config({ actions: { mode: 'only' } })), null);
    assert.equal(stepConfigFault(config({ actions: 'all' })), 'actions');
    assert.equal(stepConfigFault(config({ actions: { mode: 'some' } })), 'actions');
    assert.equal(stepConfigFault(config({ actions: { mode: 'all', actionIds: [''] } })), 'actions');
    assert.equal(stepConfigFault(config({ hiddenCounterIds: 'heat' })), 'hiddenCounterIds');
    assert.equal(stepConfigFault(config({ lockedCounterIds: [1] })), 'lockedCounterIds');
    assert.equal(
      stepConfigFault(config({ hiddenCounterIds: [1], lockedCounterIds: [2] })),
      'hiddenCounterIds'
    );
    assert.equal(stepConfigFault(undefined), 'actions');
  });
});

describe('counterInstanceNumberFault', () => {
  it('names the first null number', () => {
    assert.equal(counterInstanceNumberFault({ start: 0, min: undefined }), null);
    assert.equal(counterInstanceNumberFault(undefined), null);
    for (const key of ['start', 'startFormula', 'min', 'max', 'target']) {
      assert.equal(counterInstanceNumberFault({ [key]: null }), key);
    }
    assert.equal(counterInstanceNumberFault({ max: null, start: null }), 'start');
  });
});

describe('actionAdjustmentEntryFault', () => {
  const entry = (extra = {}) => ({ id: 'adj', op: 'add', target: 'cost', amount: '1', ...extra });
  it('names the entry fault, else a While rule that does not parse', () => {
    assert.equal(actionAdjustmentEntryFault(entry()), null);
    assert.equal(actionAdjustmentEntryFault(entry({ when: { rules: [rule('heat')] } })), null);
    assert.equal(actionAdjustmentEntryFault(entry({ op: 'halve' })), 'op');
    assert.equal(actionAdjustmentEntryFault(null), 'id');
    assert.equal(
      actionAdjustmentEntryFault(entry({ when: { rules: [{ source: 'x' }] } })),
      'rules'
    );
    assert.equal(actionAdjustmentEntryFault(entry({ when: { rules: [null] } })), 'rules');
    assert.equal(actionAdjustmentEntryFault(entry({ op: 'halve', when: { rules: [null] } })), 'op');
  });
});

describe('the Counter Rule collectors', () => {
  const action = {
    availability: { rules: [rule('a')] },
    effects: [{ when: { rules: [rule('e')] } }],
  };
  const view = {
    iterative: { success: [rule('s')], failure: [rule('f')] },
    resultGroups: [{ producedWhen: [{ rules: [rule('r')] }] }],
  };
  const ids = (rules) => rules.map((entry) => entry.counterId);

  it('read each list in its order', () => {
    assert.deepEqual(ids(actionCounterRules(action)), ['a', 'e']);
    assert.deepEqual(ids(stepCounterRules(view)), ['s', 'f', 'r']);
    assert.deepEqual(ids(attemptCounterRules(action, view)), ['a', 's', 'f', 'e', 'r']);
  });

  it('stepCounterRules equals attemptCounterRules with no action', () => {
    assert.deepEqual(stepCounterRules(view), attemptCounterRules(null, view));
  });

  it('return [] for an absent action, list or view', () => {
    assert.deepEqual(actionCounterRules(undefined), []);
    assert.deepEqual(actionCounterRules({}), []);
    assert.deepEqual(
      actionCounterRules({ availability: {}, effects: [null, {}, { when: {} }] }),
      []
    );
    assert.deepEqual(stepCounterRules(undefined), []);
    assert.deepEqual(stepCounterRules({}), []);
    assert.deepEqual(stepCounterRules({ iterative: null, resultGroups: [null, {}] }), []);
    assert.deepEqual(stepCounterRules({ resultGroups: [{ producedWhen: [null, {}] }] }), []);
    assert.deepEqual(attemptCounterRules(undefined, undefined), []);
  });
});
