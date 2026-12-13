/**
 * The coded issues `Result.validate` returns: every code renders its params, an alternative's
 * issue keeps its own code and params, and the formula, strategy and quantity issues name theirs.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { quantityFormulaProblem } from '../src/utils/rollFormulaRollability.js';

import { seededRollClass } from './helpers/seededRoll.js';

Object.assign(globalThis, { foundry: { utils: { randomID: () => 'minted' } } });

const { Result, RESULT_ISSUE_CODES: CODES, resultIssue } = await import('../src/models/Result.js');
const { RECIPE_MODE_ISSUE_CODES, SALVAGE_MODE_ISSUE_CODES, resolutionModeIssue } =
  await import('../src/systems/resolutionModeIssueCodes.js');

const member = (id, extra = {}) => ({ id, componentId: `comp-${id}`, quantity: 1, ...extra });
const ranged = (id, from, to) => member(id, { selectionRange: { from, to } });
const codedOnly = (issues) => issues.map(({ code, params }) => ({ code, params }));
const issueOf = (issues, code) => issues.find((issue) => issue.code === code);

/** Params that record each key a message template reads and answer a distinct sample for it. */
function probe() {
  const read = new Set();
  const params = new Proxy(
    {},
    {
      get(_target, key) {
        if (typeof key !== 'string' || key === 'alternative') return undefined;
        read.add(key);
        return key === 'field' ? 'quantity' : `${key}-sample`;
      },
    }
  );
  return { params, read };
}

/** Renders every code of `table` through `build`, checking each param it reads is rendered. */
function assertTemplatesRender(table, build) {
  for (const code of Object.values(table)) {
    const { params, read } = probe();
    const { message } = build(code, params);
    assert.ok(!message.includes('undefined') && !message.includes('[object'), code);
    for (const key of read) {
      if (key === 'field') continue;
      assert.ok(message.includes(`${key}-sample`), `${code} renders ${key}`);
    }
  }
}

test('every result issue code renders its params and never an unset value', () => {
  assertTemplatesRender(CODES, resultIssue);
});

test('every salvage and recipe mode issue code renders its params and never an unset value', () => {
  assertTemplatesRender(SALVAGE_MODE_ISSUE_CODES, resolutionModeIssue);
  assertTemplatesRender(RECIPE_MODE_ISSUE_CODES, resolutionModeIssue);
});

test('each formula field renders a distinct message', () => {
  const fields = ['quantity', 'awardCount', 'selection'];
  for (const code of [CODES.FORMULA_UNROLLABLE, CODES.FORMULA_NEVER_POSITIVE]) {
    const messages = fields.map((field) => resultIssue(code, { field }).message);
    assert.equal(new Set(messages).size, fields.length, code);
    for (const message of messages) assert.ok(!message.includes('undefined'));
  }
});

test('an alternative message ends with the inner message and differs from it', () => {
  for (const code of Object.values(CODES)) {
    const { params: recorder, read } = probe();
    resultIssue(code, recorder);
    const params = Object.fromEntries([...read].map((key) => [key, recorder[key]]));
    const inner = resultIssue(code, params).message;
    const nested = resultIssue(code, { ...params, alternative: 2 }).message;
    assert.ok(nested.endsWith(inner), code);
    assert.notEqual(nested, inner, code);
  }
  const group = new Result({ id: 'g', alternatives: [member('a'), { id: 'b', quantity: 1 }] });
  const { issues } = group.validate();
  const inner = resultIssue(CODES.COMPONENT_MISSING).message;
  assert.ok(issues[0].message.endsWith(inner));
  assert.notEqual(issues[0].message, inner);
});

test('an alternative issue keeps the inner code and its own params, adding the position', () => {
  const group = new Result({
    id: 'g',
    alternatives: [member('a'), member('b', { kind: 'activity' })],
  });
  assert.deepEqual(codedOnly(group.validate().issues), [
    { code: CODES.KIND_UNKNOWN, params: { kind: 'activity', alternative: 2 } },
  ]);
});

test('formula issues name the field they belong to', () => {
  const { Roll } = seededRollClass({
    maxima: { '1d4 - 10': -6, '1d6 - 9': -3 },
    unparsable: ['1d4]'],
  });
  const fieldOf = (payload, code) =>
    issueOf(new Result(payload).validate({ Roll }).issues, code)?.params.field;

  assert.equal(
    fieldOf(member('a', { quantityFormula: '1d4]' }), CODES.FORMULA_UNROLLABLE),
    'quantity'
  );
  assert.equal(
    fieldOf(member('a', { quantityFormula: '1d4 - 10' }), CODES.FORMULA_NEVER_POSITIVE),
    'quantity'
  );
  const upTo = {
    id: 'g',
    awardStrategy: 'upTo',
    alternatives: [member('a'), member('b')],
  };
  assert.equal(
    fieldOf({ ...upTo, awardCountFormula: '1d4]' }, CODES.FORMULA_UNROLLABLE),
    'awardCount'
  );
  assert.equal(
    fieldOf({ ...upTo, awardCountFormula: '1d4 - 10' }, CODES.FORMULA_NEVER_POSITIVE),
    'awardCount'
  );
  const rolled = {
    id: 'g',
    chooser: 'rolled',
    alternatives: [ranged('a', 1, 3), ranged('b', 4, 6)],
  };
  assert.equal(
    fieldOf({ ...rolled, selectionFormula: '1d4]' }, CODES.FORMULA_UNROLLABLE),
    'selection'
  );
  assert.equal(
    fieldOf({ ...rolled, selectionFormula: '1d6 - 9' }, CODES.FORMULA_NEVER_POSITIVE),
    'selection'
  );
});

test('quantityFormulaProblem names an unrollable formula and passes a fine one', () => {
  const { Roll } = seededRollClass({ maxima: { '1d4': 4, '1d4 - 10': -6 }, unparsable: ['1d4]'] });
  assert.equal(quantityFormulaProblem('1d4]', Roll), 'unrollable');
  assert.equal(quantityFormulaProblem('1d4 - 10', Roll), 'neverPositive');
  assert.equal(quantityFormulaProblem('1d4', Roll), null);
  assert.equal(quantityFormulaProblem('1d4]', undefined), null, 'no dice engine decides nothing');
});

test('an unknown award strategy and a non-positive quantity are coded with their params', () => {
  const group = new Result({
    id: 'g',
    awardStrategy: 'everything',
    alternatives: [member('a'), member('b')],
  });
  assert.deepEqual(codedOnly(group.validate().issues), [
    { code: CODES.AWARD_STRATEGY_UNKNOWN, params: { awardStrategy: 'everything' } },
  ]);
  const negative = new Result({ componentId: 'ore', quantity: -1 }).validate();
  assert.deepEqual(codedOnly(negative.issues), [{ code: CODES.QUANTITY_NOT_POSITIVE, params: {} }]);
});
