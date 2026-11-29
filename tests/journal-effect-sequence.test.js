import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createJournalEffectSequence,
  setJournalWriteProgressSink,
} from '../src/systems/journalEffectSequence.js';
import { transitionExecutionJournal } from '../src/systems/runExecutionJournal.js';

const plan = {
  operationId: 'operation-1',
  requestId: 'request-1',
  baseRunRevision: 0,
  intent: null,
  effects: ['a', 'b', 'c'].map((effectId) => ({ effectId, kind: effectId, planned: null })),
};

/** A journal store whose nth write (1-based) rejects when listed in `failWrites`. */
function createStore({ failWrites = [], failRecovery = false } = {}) {
  const store = {
    journal: transitionExecutionJournal(null, [
      { type: 'plan', plan },
      { type: 'effectApplying', effectId: 'a' },
    ]),
    writes: [],
    attempts: 0,
    flushed: [],
  };
  store.persist = async (transitions) => {
    store.attempts += 1;
    const rejected =
      failWrites.includes(store.attempts) ||
      (failRecovery && transitions[0]?.type === 'recoveryRequired');
    if (rejected) throw new Error(`write ${store.attempts} rejected`);
    store.journal = transitionExecutionJournal(store.journal, transitions);
    store.writes.push(transitions.map((step) => `${step.type}:${step.effectId ?? ''}`));
    return store.journal;
  };
  store.sequence = createJournalEffectSequence({
    persist: store.persist,
    onFlush: (run) => {
      store.flushed.push(run);
    },
  });
  return store;
}

const phases = (store) => store.journal.effects.map((effect) => effect.phase).join(',');

test('receipts ride with the next effect marker and the commit', async () => {
  const store = createStore();
  store.sequence.applied('a', { n: 1 });
  assert.deepEqual(store.sequence.pending(), { effectId: 'a', receipt: { n: 1 } });
  await store.sequence.begin('b');
  assert.equal(store.sequence.pending(), null);
  store.sequence.applied('b', { n: 2 });
  await store.sequence.begin('c');
  store.sequence.applied('c', null);
  await store.sequence.commit({ done: true });
  assert.deepEqual(store.writes, [
    ['effectApplied:a', 'effectApplying:b'],
    ['effectApplied:b', 'effectApplying:c'],
    ['effectApplied:c', 'commit:'],
  ]);
  assert.equal(store.journal.status, 'committed');
  assert.equal(store.flushed.length, 3);
});

test('a settled no-op effect is recorded applying then applied inside the next write', async () => {
  const store = createStore();
  store.sequence.applied('a', 1);
  store.sequence.recordNoop('b', []);
  await store.sequence.begin('c');
  assert.deepEqual(store.writes, [
    ['effectApplied:a', 'effectApplying:b', 'effectApplied:b', 'effectApplying:c'],
  ]);
  assert.equal(phases(store), 'applied,applied,applying');
});

test('a rejected plan-adjacent write with nothing queued rethrows and marks nothing', async () => {
  const store = createStore({ failWrites: [1] });
  await assert.rejects(() => store.sequence.begin('b'), /write 1 rejected/);
  assert.equal(store.attempts, 1);
  assert.equal(phases(store), 'applying,planned,planned');
});

test('a rejected middle write persists the queued receipt alone and rethrows the original', async () => {
  const store = createStore({ failWrites: [1] });
  store.sequence.applied('a', { n: 1 });
  await assert.rejects(() => store.sequence.begin('b'), /write 1 rejected/);
  assert.equal(phases(store), 'applied,planned,planned');
  assert.equal(store.journal.status, 'planned');
  assert.equal(store.sequence.pending(), null);
});

test('a rejected commit write persists the queued receipt alone', async () => {
  const store = createStore();
  store.sequence.applied('a', 1);
  await store.sequence.begin('b');
  store.sequence.applied('b', 2);
  await store.sequence.begin('c');
  store.sequence.applied('c', 3);
  store.attempts = 0;
  const failing = createJournalEffectSequence({
    persist: async (transitions) => {
      store.attempts += 1;
      if (store.attempts === 1) throw new Error('commit rejected');
      return store.persist(transitions);
    },
  });
  failing.applied('c', 3);
  await assert.rejects(() => failing.commit({}), /commit rejected/);
  assert.equal(phases(store), 'applied,applied,applied');
  assert.equal(store.journal.status, 'planned');
});

test('recovery is marked only when the queued receipt cannot be persisted either', async () => {
  const store = createStore({ failWrites: [1, 2] });
  store.sequence.applied('a', 1);
  await assert.rejects(() => store.sequence.begin('b'), { code: 'RECOVERY_REQUIRED' });
  assert.equal(store.journal.status, 'recoveryRequired');
  assert.equal(phases(store), 'applying,planned,planned');
});

test('a failing recovery write still raises the recovery error', async () => {
  const store = createStore({ failWrites: [1, 2], failRecovery: true });
  store.sequence.applied('a', 1);
  await assert.rejects(() => store.sequence.begin('b'), { code: 'RECOVERY_REQUIRED' });
  assert.equal(store.journal.status, 'planned');
});

test('a throwing outcome persists the queued receipt before the error surfaces', async () => {
  const store = createStore();
  store.sequence.applied('a', 1);
  const error = await store.sequence.salvage(new Error('outcome threw'));
  assert.equal(error.message, 'outcome threw');
  assert.equal(phases(store), 'applied,planned,planned');
  assert.deepEqual(store.writes, [['effectApplied:a']]);
});

test('a throwing flush callback never fails a landed write', async () => {
  const store = createStore();
  const sequence = createJournalEffectSequence({
    persist: store.persist,
    onFlush: () => {
      throw new Error('liveness failed');
    },
  });
  sequence.applied('a', 1);
  await sequence.begin('b');
  assert.equal(phases(store), 'applied,applying,planned');
});

test('the installed write-progress sink hears every landed write and never a rejected one', async (t) => {
  const heard = [];
  setJournalWriteProgressSink((run) => {
    heard.push(run);
  });
  t.after(() => setJournalWriteProgressSink(null));
  const store = createStore({ failWrites: [2] });
  store.sequence.applied('a', { n: 1 });
  await store.sequence.begin('b');
  assert.equal(heard.length, 1);
  store.sequence.applied('b', { n: 2 });
  await assert.rejects(store.sequence.begin('c'));
  assert.deepEqual(heard.length, store.flushed.length, 'the sink follows the same landed writes');
});

test('a throwing write-progress sink never fails a landed write', async (t) => {
  setJournalWriteProgressSink(() => {
    throw new Error('sink failed');
  });
  t.after(() => setJournalWriteProgressSink(null));
  const store = createStore();
  store.sequence.applied('a', { n: 1 });
  await store.sequence.begin('b');
  assert.equal(phases(store), 'applied,applying,planned');
});
