/**
 * The reading of a step's pending rest (issue 3169): whether it is due at the journal's world
 * time, and the run bar's cancel, which a rest not yet due withholds.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { workpieceBar } from '../../src/ui/svelte/apps/journal/iterative/workpieceBar.js';

const READY_AT = 5000;
const restingRun = (rest = { readyAt: READY_AT, label: 'Tempering' }) => ({
  id: 'run',
  actions: {},
  steps: [{}],
  iterative: { focusStepIndex: 0, rest },
});
const barAt = (now, run = restingRun()) =>
  workpieceBar({ run, busy: false, canCancel: true, reason: '', localize: String, now });

test('the bar withholds cancel while the rest is pending, and returns it from the ready moment', () => {
  assert.equal(barAt(READY_AT - 1).cancel, null, 'below the ready moment');
  assert.notEqual(barAt(READY_AT).cancel, null, 'at the ready moment');
  assert.notEqual(barAt(READY_AT + 1).cancel, null, 'past it');
  assert.equal(barAt(Number.NaN).cancel, null, 'a world time that cannot be read is not due');
  assert.notEqual(barAt(0, restingRun(null)).cancel, null, 'no rest, so cancel');
});
