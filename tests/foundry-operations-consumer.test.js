import assert from 'node:assert/strict';
import test from 'node:test';

import {
  outcomeFailures,
  timingProblem,
  waitedBefore,
} from '../scripts/foundry-operations/scenarios/consumerHandler.mjs';

const registered = { success: true, outcome: 'registered' };
const seenAt = (when, at, overrides = {}) => ({
  readyAt: 100,
  fabricateReadyAt: 200,
  registration: { when, at, answer: registered, before: null, composed: when === 'fabricateReady' },
  ...overrides,
});

test('a registration after fabricate.ready is the wake timing, and one in ready is not', () => {
  assert.equal(timingProblem('fabricateReady', seenAt('fabricateReady', 201)), null);
  assert.match(timingProblem('fabricateReady', seenAt('fabricateReady', 150)), /before fabricate/);
  assert.equal(timingProblem('ready', seenAt('ready', 100)), null);
  assert.match(timingProblem('ready', seenAt('ready', 250)), /not registered in the ready hook/);
});

test('a registration that is missing, at another time, or refused is a timing problem', () => {
  assert.match(timingProblem('ready', { registration: null }), /not registered at ready/);
  assert.match(timingProblem('ready', seenAt('fabricateReady', 201)), /not registered at ready/);
  const refused = seenAt('ready', 100);
  refused.registration.answer = { success: false, outcome: 'moduleInactive' };
  assert.match(timingProblem('ready', refused), /answered moduleInactive/);
});

test('ready registers before Fabricate is composed, and fabricate.ready after', () => {
  const early = seenAt('fabricateReady', 201);
  early.registration.composed = false;
  assert.match(timingProblem('fabricateReady', early), /was not composed/);
  const late = seenAt('ready', 100);
  late.registration.composed = true;
  assert.match(timingProblem('ready', late), /was composed when the handler registered at ready/);
});

const waiting = { state: 'accepted', effectStates: [{ effectId: 'mark', phase: 'pending' }] };
const readBy = (effect) => ({ registration: { before: { operation: { effects: [effect] } } } });

test('the effect waited before the reload, on the server and in tab 1 when it could read', () => {
  assert.deepEqual(waitedBefore(waiting, { registration: { before: null } }), {
    stored: 'pending',
    readByTab1: null,
  });
  const read = readBy({ effectId: 'mark', phase: 'pending', awaitingHandler: true });
  assert.deepEqual(waitedBefore(waiting, read).readByTab1, { awaitingHandler: true });
});

test('no witness when the effect had run, or tab 1 read it as not waiting', () => {
  const ran = { state: 'completed', effectStates: [{ effectId: 'mark', phase: 'applied' }] };
  assert.equal(waitedBefore(ran, null), null);
  const notWaiting = readBy({ effectId: 'mark', phase: 'pending', awaitingHandler: false });
  assert.equal(waitedBefore(waiting, notWaiting), null);
});

const receipt = { handlerReceipt: { at: 42 } };
const outcome = (overrides = {}) => ({
  after: {
    operations: {
      op: {
        state: 'completed',
        effectStates: [{ evidence: { subwrites: [{ phase: 'applied', receipt }] } }],
      },
    },
  },
  mark: 42,
  operationId: 'op',
  appliedAtB: [{ seq: 1 }],
  aWrites: { A1: [{ seq: 5 }], A2: [] },
  ...overrides,
});

test('one mark, applied by tab 1 and matching the receipt, passes', () => {
  assert.deepEqual(outcomeFailures(outcome()), []);
});

const mutants = [
  [
    'the record never completes',
    { after: { operations: { op: { state: 'accepted' } } } },
    /record is accepted/,
  ],
  ['the actor carries no mark', { mark: null }, /holds no mark/],
  ['the mark is not the receipt', { mark: 7 }, /not the actor's mark/],
  ['the actor is marked twice', { appliedAtB: [{ seq: 1 }, { seq: 2 }] }, /2 times/],
  ['A2 marks the actor', { aWrites: { A1: [{ seq: 5 }], A2: [{ seq: 9 }] } }, /A2/],
  ['tab 1 never marks the actor', { aWrites: { A1: [], A2: [] } }, /A1 marked the actor 0 times/],
];

for (const [name, overrides, reason] of mutants) {
  test(`the consumer scenario fails when ${name}`, () => {
    assert.match(outcomeFailures(outcome(overrides)).join('; '), reason);
  });
}
