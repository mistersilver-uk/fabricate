/**
 * Which finished records the run-authority ledger drops, and the payload that drops
 * them inside the settled-state write's own value tree.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  JOURNAL_RUN_LATE_REPLY_WINDOW_MS,
  JOURNAL_RUN_RECONCILIATION_RETENTION_COUNT,
  JOURNAL_RUN_REQUEST_RETENTION_COUNT,
  JOURNAL_RUN_REQUEST_RETENTION_MS,
  applyJournalRunRetention,
  pruneJournalRunAuthorityState,
  ledgerStatePayload,
  reconciliationsWritten,
  retainedStatePayload,
} from '../src/systems/journalRunLedgerRetention.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import { countForcedDeletions, deletedKey, forEachDeletionForm } from './helpers/forcedDeletion.js';

const NOW = 10 * JOURNAL_RUN_REQUEST_RETENTION_MS;
const DAY_AND_A_BIT = JOURNAL_RUN_REQUEST_RETENTION_MS + 1;

const settledAgo = (age) => ({ kind: 'command', status: 'settled', settledAt: NOW - age });
const tokenExpiredAgo = (status, age) => ({ status, expiresAt: NOW - age, binding: {} });

function ledgerState({ requests = {}, prepareTokens = {}, reconciliations = [] } = {}) {
  return { version: 1, requests, prepareTokens, reconciliations };
}

test('pins the retention bounds the ledger spec states', () => {
  assert.equal(JOURNAL_RUN_REQUEST_RETENTION_MS, 24 * 60 * 60 * 1000);
  assert.equal(JOURNAL_RUN_REQUEST_RETENTION_COUNT, 200);
  assert.equal(JOURNAL_RUN_RECONCILIATION_RETENTION_COUNT, 50);
  assert.equal(JOURNAL_RUN_LATE_REPLY_WINDOW_MS, 120_000);
});

test('drops a settled request older than the retention window and keeps a younger one', () => {
  const state = ledgerState({
    requests: {
      old: settledAgo(DAY_AND_A_BIT),
      young: settledAgo(JOURNAL_RUN_REQUEST_RETENTION_MS),
    },
  });
  assert.deepEqual(pruneJournalRunAuthorityState(state, NOW).requests, ['old']);
});

test('never drops an unfinished, reconciled, abandoned or unknown-status request at any age', () => {
  const ancient = 30 * JOURNAL_RUN_REQUEST_RETENTION_MS;
  const requests = Object.fromEntries(
    ['processing', 'recoveryRequired', 'reconciled', 'abandoned', 'mystery', undefined].map(
      (status, index) => [`r${index}`, { status, settledAt: NOW - ancient, reconciledAt: 0 }]
    )
  );
  requests.unstamped = { status: 'settled' };
  assert.deepEqual(pruneJournalRunAuthorityState(ledgerState({ requests }), NOW).requests, []);
});

test('caps settled requests at the newest retained count once past the late-reply window', () => {
  const requests = {};
  const overCap = 3;
  for (let index = 0; index < JOURNAL_RUN_REQUEST_RETENTION_COUNT + overCap; index += 1) {
    requests[`r${index}`] = settledAgo(JOURNAL_RUN_LATE_REPLY_WINDOW_MS + 1 + index);
  }
  const pruned = pruneJournalRunAuthorityState(ledgerState({ requests }), NOW).requests;
  assert.deepEqual(
    pruned.toSorted(byCodePoint),
    ['r200', 'r201', 'r202'],
    'only the oldest records beyond the cap are dropped'
  );
});

test('keeps a record beyond the cap while a late reply may still arrive for it', () => {
  const requests = {};
  for (let index = 0; index <= JOURNAL_RUN_REQUEST_RETENTION_COUNT; index += 1) {
    requests[`r${index}`] = settledAgo(index);
  }
  const total = Object.keys(requests).length;
  assert.equal(total, JOURNAL_RUN_REQUEST_RETENTION_COUNT + 1);
  const youngest = JOURNAL_RUN_LATE_REPLY_WINDOW_MS;
  requests[`r${JOURNAL_RUN_REQUEST_RETENTION_COUNT}`] = settledAgo(youngest);
  const state = ledgerState({ requests });
  assert.deepEqual(pruneJournalRunAuthorityState(state, NOW).requests, [], 'inside the window');
  requests[`r${JOURNAL_RUN_REQUEST_RETENTION_COUNT}`] = settledAgo(youngest + 1);
  assert.deepEqual(pruneJournalRunAuthorityState(state, NOW).requests, ['r200'], 'past it');
});

test('never drops the record its own write settles', () => {
  const state = ledgerState({ requests: { own: settledAgo(DAY_AND_A_BIT) } });
  assert.deepEqual(
    pruneJournalRunAuthorityState(state, NOW, { keepRequestId: 'own' }).requests,
    []
  );
});

test('drops a consumed or released token expired past the window, never an active one', () => {
  const state = ledgerState({
    prepareTokens: {
      consumed: tokenExpiredAgo('consumed', DAY_AND_A_BIT),
      released: tokenExpiredAgo('released', DAY_AND_A_BIT),
      recent: tokenExpiredAgo('consumed', JOURNAL_RUN_REQUEST_RETENTION_MS),
      active: tokenExpiredAgo('active', 30 * JOURNAL_RUN_REQUEST_RETENTION_MS),
      unknown: tokenExpiredAgo('mystery', DAY_AND_A_BIT),
      unstamped: { status: 'released' },
    },
  });
  assert.deepEqual(pruneJournalRunAuthorityState(state, NOW).prepareTokens, [
    'consumed',
    'released',
  ]);
});

test('skips a key the forced deletion refuses to address', () => {
  const requests = {
    'dotted.id': settledAgo(DAY_AND_A_BIT),
    constructor: settledAgo(DAY_AND_A_BIT),
  };
  const prepareTokens = { 'dotted.token': tokenExpiredAgo('consumed', DAY_AND_A_BIT) };
  const plan = pruneJournalRunAuthorityState(ledgerState({ requests, prepareTokens }), NOW);
  assert.deepEqual(plan.requests, []);
  assert.deepEqual(plan.prepareTokens, []);
});

test('trims reconciliations to the newest retained entries, by a shorter array', () => {
  const entries = Array.from({ length: 53 }, (_, index) => ({ claimId: `c${index}`, at: index }));
  const plan = pruneJournalRunAuthorityState(ledgerState({ reconciliations: entries }), NOW);
  assert.deepEqual(plan.reconciliations, entries.slice(3));
  const short = ledgerState({ reconciliations: entries.slice(0, 50) });
  assert.equal(pruneJournalRunAuthorityState(short, NOW).reconciliations, null);
});

test('applies a plan to the in-memory state', () => {
  const entries = Array.from({ length: 51 }, (_, index) => ({ at: index }));
  const state = ledgerState({
    requests: { old: settledAgo(DAY_AND_A_BIT), keep: settledAgo(0) },
    prepareTokens: { spent: tokenExpiredAgo('released', DAY_AND_A_BIT) },
    reconciliations: entries,
  });
  applyJournalRunRetention(state, pruneJournalRunAuthorityState(state, NOW));
  assert.deepEqual(Object.keys(state.requests), ['keep']);
  assert.deepEqual(state.prepareTokens, {});
  assert.equal(state.reconciliations.length, 50);
});

/** The keys a payload node deletes, in either form. */
const deletedKeys = (node) =>
  Object.entries(node).flatMap(([key, value]) => {
    const deleted = deletedKey(key, value);
    return deleted === null ? [] : [deleted];
  });

forEachDeletionForm(
  'deletes only the planned keys the stored flag still holds',
  async (deletion) => {
    deletion.apply();
    const stored = ledgerState({
      requests: { old: settledAgo(DAY_AND_A_BIT), keep: settledAgo(0) },
      prepareTokens: { spent: tokenExpiredAgo('released', DAY_AND_A_BIT) },
    });
    const state = structuredClone(stored);
    const plan = { requests: ['old', 'gone'], prepareTokens: ['spent'], reconciliations: null };
    applyJournalRunRetention(state, plan);
    const before = structuredClone(state);

    const payload = retainedStatePayload(state, stored, plan);

    assert.deepEqual(
      deletedKeys(payload.requests),
      ['old'],
      'a key the stored flag lacks is skipped'
    );
    assert.deepEqual(deletedKeys(payload.prepareTokens), ['spent']);
    deletion.assertOperators(payload, 2);
    assert.equal(payload.requests.keep.status, 'settled', 'retained records still ride the write');
    assert.deepEqual(state, before, 'the in-memory state carries no deletion');
  }
);

test('writes a parent the stored flag lacks without any deletion under it', () => {
  const state = ledgerState();
  const plan = { requests: ['old'], prepareTokens: ['spent'], reconciliations: null };
  const payload = retainedStatePayload(state, { version: 1 }, plan);
  assert.deepEqual(payload, state);
  assert.notEqual(payload, state, 'the payload is always a clone');
  assert.equal(countForcedDeletions(retainedStatePayload(state, undefined, plan)), 0);
});

test('sends reconciliations only with a write that changed them', () => {
  const entry = { claimId: 'c', requestId: 'r', disposition: 'reconciled', at: 1 };
  const state = ledgerState({ reconciliations: [entry] });
  const empty = { requests: [], prepareTokens: [], reconciliations: null };
  assert.equal(Object.hasOwn(ledgerStatePayload(state, state, null), 'reconciliations'), false);
  assert.equal(Object.hasOwn(ledgerStatePayload(state, state, empty), 'reconciliations'), false);
  const reconciled = ledgerStatePayload(state, state, reconciliationsWritten(state));
  assert.deepEqual(reconciled.reconciliations, [entry]);
  const trim = { ...empty, reconciliations: [entry] };
  assert.deepEqual(ledgerStatePayload(state, state, trim).reconciliations, [entry]);
  assert.deepEqual(ledgerStatePayload(state, state, null).requests, state.requests);
});
