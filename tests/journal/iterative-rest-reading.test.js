/**
 * The reading of a step's pending rest (issue 3169): whether it is due at the journal's world
 * time, and the run bar's cancel, which a rest not yet due withholds.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  pendingRest,
  plural,
  restDue,
  restReading,
} from '../../src/ui/presenters/iterative/iterativeRest.js';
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

const localize = (key, data) => (data ? `${key}:${JSON.stringify(data)}` : key);
const REST = Object.freeze({ readyAt: READY_AT, label: 'Slow TEMPERING' });

test('no rest reads as no reading', () => {
  assert.equal(restReading(null, { now: 0, localize }), null);
  assert.equal(restReading(undefined, { now: 0, localize }), null);
});

test('a rest is due from its ready moment on, and never at a world time that is not finite', () => {
  assert.deepEqual(
    [READY_AT - 1, READY_AT, READY_AT + 1, Number.NaN, Infinity].map((now) => restDue(REST, now)),
    [false, true, true, false, false]
  );
});

test('a pending rest names its moment, and a due one says it is over, the label as authored', () => {
  const asked = [];
  const whenOf = (at) => {
    asked.push(at);
    return 'Day 5';
  };
  assert.deepEqual(restReading(REST, { now: READY_AT - 1, whenOf, localize }), {
    label: 'Slow TEMPERING',
    readyAt: READY_AT,
    due: false,
    when: 'Day 5',
    note: 'FABRICATE.App.Journal.Iterative.Card.Resting:{"label":"Slow TEMPERING","when":"Day 5"}',
  });
  for (const now of [READY_AT, READY_AT + 1]) {
    const reading = restReading(REST, { now, whenOf, localize });
    assert.equal(reading.due, true);
    assert.equal(reading.note, 'FABRICATE.App.Journal.Status.restOver:{"label":"Slow TEMPERING"}');
    assert.equal(reading.when, 'Day 5', 'the moment is worded even once due');
  }
  assert.deepEqual(asked, [READY_AT, READY_AT, READY_AT], 'whenOf is asked once a reading');
  const unread = restReading(REST, { now: Number.NaN, whenOf, localize });
  assert.equal(unread.due, false);
});

test('with no calendar the moment is empty', () => {
  const reading = restReading(REST, { now: 0, localize });
  assert.equal(reading.when, '');
  assert.equal(
    reading.note,
    'FABRICATE.App.Journal.Iterative.Card.Resting:{"label":"Slow TEMPERING","when":""}'
  );
});

test('a rest with no authored name still reads "Resting"', () => {
  const pending = { stepIndex: 0, readyAt: READY_AT, terminal: { resultGroupId: 'set' } };
  const rest = pendingRest({
    pending,
    focusStepIndex: 0,
    step: null,
    recipeLike: null,
    redacted: false,
    localize,
  });
  assert.equal(rest.label, 'FABRICATE.App.Journal.Status.resting');
  assert.match(
    restReading(rest, { now: 0, localize }).note,
    /"label":"FABRICATE\.App\.Journal\.Status\.resting"/
  );
});

test('plural picks one only for exactly 1', () => {
  assert.equal(plural(1, 'a', 'b'), 'a');
  for (const count of [0, 2, '1', Number.NaN]) assert.equal(plural(count, 'a', 'b'), 'b');
});
