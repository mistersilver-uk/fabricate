/** The Circumstances card's reads: the block's shape, the readiness faults and the open row. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CIRCUMSTANCE_READINESS_MESSAGES,
  CIRCUMSTANCE_WARNING_CODES,
} from '../src/systems/iterative/circumstanceReadiness.js';
import {
  RANGE_CODES,
  ROLL_CODES,
  START_CODES,
  blockFaults,
  circumstanceBlock,
  circumstanceFaults,
  firstFaultedId,
  openCircumstanceId,
  rangeFaulted,
  rowFaults,
  startOptions,
} from '../src/ui/svelte/apps/manager/iterative/circumstancesCardModel.js';

const entry = (id, label, extra = {}) => ({
  id,
  label,
  tint: null,
  range: null,
  next: null,
  checkBonus: 0,
  ...extra,
});
const LIBRARY = {
  circumstances: {
    enabled: true,
    startId: 'missing',
    roll: '1d100',
    list: [
      entry('a', 'A', { range: { min: 50, max: 10 } }),
      entry('b', 'B', { range: { min: 1, max: 30 } }),
      entry('c', 'C', { range: { min: 20, max: 60 } }),
    ],
  },
};

test('circumstanceBlock reads null, off and valid blocks', () => {
  assert.deepEqual(circumstanceBlock(null), { kept: false, on: false, list: [] });
  assert.deepEqual(circumstanceBlock(undefined), { kept: false, on: false, list: [] });
  const off = { enabled: false, startId: '', roll: '1d100', list: [entry('a', 'A')] };
  assert.deepEqual(circumstanceBlock(off), { kept: false, on: false, list: [] });
  const on = { ...off, enabled: true };
  assert.deepEqual(circumstanceBlock(on), { kept: false, on: true, list: on.list });
});

test('an invalid block is kept as authored, and shows no list', () => {
  const invalid = { enabled: true, list: 'nope' };
  assert.deepEqual(circumstanceBlock(invalid), { kept: true, on: false, list: [] });
  assert.deepEqual(circumstanceBlock('x'), { kept: true, on: false, list: [] });
});

test('circumstanceFaults gives each readiness row its message and severity', () => {
  const faults = circumstanceFaults(LIBRARY);
  assert.deepEqual(
    faults.map(({ code, recordId }) => [code, recordId]),
    [
      ['iterativeCircumstanceStartMissing', null],
      ['iterativeCircumstanceRangeInverted', 'a'],
      ['iterativeCircumstanceRangesOverlap', 'c'],
      ['iterativeCircumstanceRollGaps', null],
    ]
  );
  for (const fault of faults) {
    assert.equal(fault.message, CIRCUMSTANCE_READINESS_MESSAGES[fault.code]);
  }
  assert.deepEqual(
    faults.map((fault) => fault.severity),
    ['critical', 'critical', 'critical', 'warning'],
    'a warning code with no severity of its own reads as a warning'
  );
  assert.ok(CIRCUMSTANCE_WARNING_CODES.includes('iterativeCircumstanceRollGaps'));
  assert.deepEqual(circumstanceFaults({}), []);
});

test('every readiness code is block-level or row-level, and the card sets never overlap', () => {
  const codes = Object.keys(CIRCUMSTANCE_READINESS_MESSAGES);
  const sets = [START_CODES, ROLL_CODES, RANGE_CODES];
  for (const set of sets) for (const code of set) assert.ok(codes.includes(code), code);
  const seen = sets.flatMap((set) => [...set]);
  assert.equal(new Set(seen).size, seen.length, 'no code sits in two sets');
  const blockLevel = new Set([...START_CODES, ...ROLL_CODES]);
  for (const code of codes) {
    const asBlock = [START_CODES, ROLL_CODES].some(
      (set) => blockFaults([{ code, recordId: null }], set).length === 1
    );
    assert.equal(asBlock, blockLevel.has(code), `${code} is read at block level only if listed`);
    const ofRow = [{ code, recordId: 'a', severity: 'critical' }];
    assert.equal(rowFaults(ofRow, 'a').length, 1, `${code} on a record reaches its row`);
    for (const set of sets) assert.equal(blockFaults(ofRow, set).length, 0, code);
  }
});

test('blockFaults keeps only record-less faults of the given codes', () => {
  const faults = circumstanceFaults(LIBRARY);
  assert.deepEqual(
    blockFaults(faults, START_CODES).map((fault) => fault.code),
    ['iterativeCircumstanceStartMissing']
  );
  assert.deepEqual(
    blockFaults(faults, ROLL_CODES).map((fault) => fault.code),
    ['iterativeCircumstanceRollGaps']
  );
  assert.deepEqual(blockFaults(faults, RANGE_CODES), []);
});

test('rowFaults lists a row range faults first', () => {
  const faults = [
    { code: 'iterativeCircumstanceUnnamed', recordId: 'a', severity: 'critical' },
    { code: 'iterativeCircumstanceRangesOverlap', recordId: 'a', severity: 'critical' },
    { code: 'iterativeCircumstanceRangeInverted', recordId: 'a', severity: 'critical' },
    { code: 'iterativeCircumstanceUnnamed', recordId: 'b', severity: 'critical' },
  ];
  assert.deepEqual(
    rowFaults(faults, 'a').map((fault) => fault.code),
    [
      'iterativeCircumstanceRangesOverlap',
      'iterativeCircumstanceRangeInverted',
      'iterativeCircumstanceUnnamed',
    ]
  );
  assert.deepEqual(rowFaults(faults, 'zz'), []);
  assert.equal(rangeFaulted(faults, 'a'), true);
  assert.equal(rangeFaulted(faults, 'b'), false);
});

test('firstFaultedId picks the first row with a critical fault, never a warning', () => {
  const list = [entry('a', 'A'), entry('b', 'B'), entry('c', 'C')];
  const faults = [
    { code: 'x', recordId: 'a', severity: 'warning' },
    { code: 'x', recordId: 'c', severity: 'critical' },
    { code: 'x', recordId: 'b', severity: 'critical' },
  ];
  assert.equal(firstFaultedId(list, faults), 'b');
  assert.equal(firstFaultedId(list, faults.slice(0, 1)), '');
  assert.equal(firstFaultedId([], faults), '');
});

test('openCircumstanceId opens the faulted row on arrival, then the GM choice while it exists', () => {
  const list = [entry('a', 'A'), entry('b', 'B')];
  assert.equal(openCircumstanceId(null, list, 'b'), 'b');
  assert.equal(openCircumstanceId('a', list, 'b'), 'a');
  assert.equal(openCircumstanceId('', list, 'b'), '', 'closing every row stays closed');
  assert.equal(openCircumstanceId('gone', list, 'b'), '');
});

test('startOptions names each circumstance by its label, else its id', () => {
  assert.deepEqual(startOptions([entry('a', 'Alpha'), entry('b', '')]), [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'b' },
  ]);
});
