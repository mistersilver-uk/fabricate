/**
 * The companion operation status view and the authority's local read: a detached copy with a fixed
 * key set, built from this browser's copy of the ledger with no claim, server call, write or pass.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { createCompanionOperationAuthority } from '../src/systems/companionOperationAuthority.js';
import {
  createCompanionOperationRecord,
  observeCompanionOperationRecord,
} from '../src/systems/companionOperationRecord.js';
import { companionOperationView } from '../src/systems/companionOperationView.js';
import {
  AUTHORITY_STATE_FLAG,
  JOURNAL_RUN_CLAIM_PAGE_ID,
} from '../src/systems/journalRunAuthority.js';

import { RECEIPT, THREW, effectEvidence, subwrite } from './helpers/companionEffectEvidence.js';

const FIRST = 'AbCdEfGhIjKlMn01';
const SECOND = 'SecondOperation1';
const STAMP = Object.freeze({ userId: 'gm-1', at: 40, reason: 'checked the sheet' });
const PRIOR = Object.freeze({ reason: 'recoveryUnproven', detail: null });
const ATTESTED = Object.freeze({ attestation: STAMP, prior: PRIOR });

const VIEW_KEYS = [
  'operationId',
  'revision',
  'state',
  'acceptedAt',
  'updatedAt',
  'source',
  'archived',
  'decisions',
  'effects',
  'audit',
  'unproven',
  'replayed',
  'recovery',
];
const EFFECT_KEYS = [
  'effectId',
  'kind',
  'phase',
  'failure',
  'waiver',
  'awaitingHandler',
  'subwrites',
];
const SUBWRITE_KEYS = [
  'subwriteId',
  'phase',
  'target',
  'receipt',
  'failure',
  'attestation',
  'replays',
];
const AUDIT_KEYS = [
  'commandId',
  'command',
  'userId',
  'at',
  'revision',
  'effectIds',
  'subwriteId',
  'attested',
  'reason',
  'discarded',
];

const effect = (effectId, kind) => ({ effectId, kind, payload: {}, requiresDecisionIds: [] });
const evidence = (subwrites, replayClass = 'structuredMarker') => ({
  evidenceVersion: 1,
  replayClass,
  failure: null,
  subwrites,
});
const auditEntry = (fields) => ({
  requestId: 'transport-request',
  userId: 'gm-1',
  at: 2,
  subwriteId: null,
  attested: null,
  reason: null,
  discarded: null,
  ...fields,
});

/** A review-required record holding every evidence form the view reshapes. */
function storedRecord(operationId = FIRST) {
  const plan = {
    schemaVersion: 1,
    source: { namespace: 'fabricate-premium', occurrenceId: 'activity-1', kind: 'resolution' },
    decisions: [{ decisionId: 'check', kind: 'roll', payload: {} }],
    effects: [
      effect('award', 'componentAward'),
      effect('credit', 'currencyCredit'),
      effect('grant', 'recipeKnowledgeGrant'),
      effect('review', 'componentAward'),
      effect('skip', 'componentAward'),
    ],
  };
  const record = createCompanionOperationRecord({ operationId, plan }, 100);
  const replayed = subwrite('applied', 'r0.a0', { replays: [{ at: 30, failure: THREW }] });
  const refused = { reason: 'attestedNotApplied', detail: ATTESTED };
  const slots = [
    evidence([subwrite('applied'), subwrite('applied', 'r0.a1', { receipt: ATTESTED })]),
    evidence([replayed], 'opaqueMacro'),
    evidence([subwrite('knownFailure', 'r0.a0', { failure: refused })]),
    evidence([subwrite('uncertain', 'r0.a0', { failure: PRIOR })]),
  ];
  const phases = ['applied', 'applied', 'knownFailure', 'reviewRequired'];
  for (const [index, slot] of slots.entries()) {
    record.effectStates[index] = { ...record.effectStates[index], phase: phases[index] };
    record.effectStates[index].evidence = slot;
  }
  record.effectStates[4] = { effectId: 'skip', phase: 'waived', evidence: null, waiver: STAMP };
  record.decisionStates[0] = { decisionId: 'check', state: 'resolved', value: 7, evidence: {} };
  record.audit = [
    auditEntry({
      commandId: 'Attest0000000001',
      command: 'attest',
      revision: 2,
      effectIds: ['award'],
      subwriteId: 'r0.a1',
      attested: 'applied',
    }),
    auditEntry({
      commandId: 'Waive00000000001',
      command: 'waive',
      revision: 3,
      effectIds: ['skip'],
    }),
  ];
  Object.assign(record, { state: 'reviewRequired', revision: 6, updatedAt: 150 });
  return observeCompanionOperationRecord(record);
}

/** Every key of every object in `value`, at any depth. */
function keysIn(value, found = new Set()) {
  if (!value || typeof value !== 'object') return found;
  for (const [key, inner] of Object.entries(value)) {
    if (!Array.isArray(value)) found.add(key);
    keysIn(inner, found);
  }
  return found;
}

test('the view has exactly its keys, lifts attestations and carries no intent, request or outcome', () => {
  const record = storedRecord();
  const view = companionOperationView(record);
  assert.deepEqual(Object.keys(view), VIEW_KEYS);
  for (const entry of view.effects) assert.deepEqual(Object.keys(entry), EFFECT_KEYS);
  const subwrites = view.effects.flatMap(({ subwrites: listed }) => listed);
  for (const entry of subwrites) assert.deepEqual(Object.keys(entry), SUBWRITE_KEYS);
  for (const entry of view.audit) assert.deepEqual(Object.keys(entry), AUDIT_KEYS);
  const keys = keysIn(view);
  for (const hidden of ['intent', 'requestId', 'outcome', 'plan', 'value', 'evidence']) {
    assert.equal(keys.has(hidden), false, hidden);
  }

  const [award, credit, grant, review, skip] = view.effects;
  const lifted = { ...STAMP, prior: PRIOR };
  assert.deepEqual(award.subwrites[0].receipt, RECEIPT);
  assert.deepEqual([award.subwrites[1].receipt, award.subwrites[1].attestation], [null, lifted]);
  assert.deepEqual(grant.subwrites[0].failure, { reason: 'attestedNotApplied', detail: null });
  assert.deepEqual(grant.subwrites[0].attestation, lifted);
  assert.deepEqual(credit.subwrites[0].replays, [{ at: 30, failure: THREW }]);
  assert.deepEqual([skip.waiver, skip.subwrites, review.phase], [STAMP, [], 'reviewRequired']);
  assert.equal(
    view.effects.every(({ awaitingHandler }) => awaitingHandler === false),
    true
  );
  assert.deepEqual(view.decisions, [{ decisionId: 'check', state: 'resolved' }]);
  assert.deepEqual(view.unproven, [{ effectId: 'review', subwriteId: 'r0.a0' }]);
  assert.deepEqual(view.replayed, [{ effectId: 'credit', subwriteId: 'r0.a0' }]);
  assert.deepEqual(view.source, record.plan.source);
  assert.deepEqual([view.archived, view.revision, view.state], [false, 6, 'reviewRequired']);
  assert.deepEqual(view.recovery, { retained: false, refusedRelease: null });
  const kinds = view.effects.map(({ kind }) => kind);
  assert.deepEqual(
    kinds,
    record.plan.effects.map(({ kind }) => kind),
    'each effect its own kind'
  );
  assert.equal(new Set(kinds).size, 3);
  const hidden = { ...record, archive: { hiddenAt: 200, hiddenBy: 'gm-1' } };
  assert.equal(companionOperationView(hidden).archived, true);
});

test('the view is detached: changing it never reaches the record or a later view', () => {
  const record = storedRecord();
  const before = structuredClone(record);
  const view = companionOperationView(record);
  const first = structuredClone(view);
  const [award, credit, grant, , skip] = view.effects;
  award.subwrites[0].target.actorUuid = 'Actor.other';
  award.subwrites[0].receipt.placed = 99;
  award.subwrites[1].attestation.prior.reason = 'changed';
  credit.subwrites[0].replays[0].failure.detail = 'changed';
  grant.subwrites[0].attestation.prior.reason = 'changed';
  skip.waiver.reason = 'changed';
  view.source.namespace = 'changed';
  view.audit[0].effectIds.push('credit');
  assert.deepEqual(record, before);
  assert.deepEqual(companionOperationView(record), first);
});

/** A page as this browser's copy holds it. */
function page(id, flags) {
  return { id, _id: id, flags, getFlag: (scope, key) => flags[scope]?.[key] };
}

/** A failed record, which no recovery pass takes. */
function failedRecord(operationId) {
  const plan = {
    ...storedRecord().plan,
    decisions: [],
    effects: [effect('award', 'componentAward')],
  };
  const record = createCompanionOperationRecord({ operationId, plan }, 100);
  record.effectStates[0] = { ...record.effectStates[0], phase: 'knownFailure' };
  record.effectStates[0].evidence = effectEvidence('knownFailure');
  return Object.assign(record, { state: 'failed', revision: 1, updatedAt: 101 });
}

/** This browser's copy of the ledger: two operations and a claim retained for the first. */
function localLedger() {
  const requests = {
    retained: { kind: 'command', operationId: FIRST, status: 'recoveryRequired', claimId: 'held' },
  };
  const claim = { journalRunClaimId: 'held', journalRunRequestId: 'retained' };
  const pages = new Map([
    [JOURNAL_RUN_CLAIM_PAGE_ID, page(JOURNAL_RUN_CLAIM_PAGE_ID, { fabricate: claim })],
    ...[FIRST, SECOND].map((id) => [
      id,
      page(id, { fabricate: { companionOperationRecord: failedRecord(id) } }),
    ]),
  ]);
  const io = () => assert.fail('the local read writes nothing');
  const state = { version: 1, requests, prepareTokens: {}, reconciliations: [] };
  const getFlag = (_scope, key) => (key === AUTHORITY_STATE_FLAG ? state : undefined);
  return { id: 'ledger', pages, getFlag, createEmbeddedDocuments: io, updateEmbeddedDocuments: io };
}

/** The companion authority over `ledger`; every claim, server and pass seam fails if reached. */
function localRealm(ledger, overrides = {}) {
  const never = (name) => () => assert.fail(`${name} is never reached by a read`);
  const gm = { id: 'gm', isGM: true };
  const authority = { run: never('run'), reconcile: never('reconcile'), availability: () => ({}) };
  return createCompanionOperationAuthority({
    authority: { ...authority, ...overrides.authority },
    createStore: never('createStore'),
    currentUser: () => gm,
    activeGM: overrides.activeGM ?? never('activeGM'),
    getUser: never('getUser'),
    emit: never('emit'),
    randomId: () => 'session-1',
    clock: never('clock'),
    readLocalLedger: overrides.readLocalLedger ?? (() => ledger),
  });
}

test('a read uses only the local copy, and names the retained claim for its own operation', () => {
  const companion = localRealm(localLedger());
  const first = companion.read(FIRST);
  assert.deepEqual([first.status, first.operationId], ['found', FIRST]);
  assert.deepEqual(
    first.operation,
    companionOperationView(failedRecord(FIRST), {
      retained: FIRST,
    })
  );
  assert.deepEqual(first.operation.recovery, { retained: true, refusedRelease: null });
  assert.deepEqual(companion.read(SECOND).operation.recovery, {
    retained: false,
    refusedRelease: null,
  });
  assert.equal(companion.read('MissingOperatio1').status, 'notFound');
  assert.equal(companion.read('not an id').status, 'invalidInput');
  assert.equal(companion.read(JOURNAL_RUN_CLAIM_PAGE_ID).reason, 'reserved-operation-id');
});

test('a refused release shows on the operation its request names until a release succeeds', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const answers = [{ success: false, reason: 'queue-timeout' }, { success: true }];
  const reconcile = async () => answers.shift();
  const companion = localRealm(localLedger(), {
    authority: { reconcile },
    activeGM: () => ({ id: 'gm', isGM: true }),
  });
  await companion.recover();
  const refused = { operationId: FIRST, reason: 'queue-timeout' };
  assert.deepEqual(companion.recoveryStatus(), { retained: FIRST, refusedRelease: refused });
  assert.deepEqual(companion.read(FIRST).operation.recovery.refusedRelease, {
    reason: 'queue-timeout',
  });
  assert.equal(companion.read(SECOND).operation.recovery.refusedRelease, null);
  await companion.recover();
  assert.equal(companion.recoveryStatus().refusedRelease, null);
});

test('a read answers unavailable without a readable copy, and invalidStored for a bad page', () => {
  const throwing = () => {
    throw new Error('no copy');
  };
  for (const readLocalLedger of [() => null, throwing]) {
    const answer = localRealm(null, { readLocalLedger }).read(FIRST);
    assert.deepEqual([answer.status, answer.reason], ['unavailable', 'ledger-unavailable']);
  }
  const broken = localLedger();
  broken.pages.get = throwing;
  assert.equal(localRealm(broken).read(FIRST).reason, 'ledger-unavailable');

  const ledger = localLedger();
  const bad = { ...failedRecord(FIRST), revision: 'one' };
  ledger.pages.set(FIRST, page(FIRST, { fabricate: { companionOperationRecord: bad } }));
  ledger.pages.set(SECOND, page(SECOND, {}));
  const companion = localRealm(ledger);
  assert.equal(companion.read(FIRST).status, 'invalidStored', 'a flag that does not validate');
  assert.equal(companion.read(SECOND).status, 'invalidStored', 'a page with no record');
  const elsewhere = page(SECOND, { fabricate: { companionOperationRecord: failedRecord(FIRST) } });
  ledger.pages.set(FIRST, elsewhere);
  assert.equal(companion.read(FIRST).status, 'invalidStored', 'a page naming another id');
  const misnamed = page(FIRST, { fabricate: { companionOperationRecord: failedRecord(SECOND) } });
  ledger.pages.set(FIRST, misnamed);
  assert.equal(companion.read(FIRST).status, 'invalidStored', 'a record naming another id');
});

test('a ledger that throws while it is read leaves the recovery fields empty', () => {
  const ledger = localLedger();
  ledger.getFlag = () => {
    throw new Error('unreadable');
  };
  const companion = localRealm(ledger);
  assert.deepEqual(companion.recoveryStatus(), { retained: null, refusedRelease: null });
  assert.deepEqual(companion.read(FIRST).operation.recovery, {
    retained: false,
    refusedRelease: null,
  });
});

test('a refused release shows only while its claim is retained, and an election gain forgets it', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let elected = 'gm';
  const answers = [{ success: false, reason: 'claim-release-failed' }, { success: true }];
  const reconcile = t.mock.fn(async () => answers.shift());
  const ledger = localLedger();
  const companion = localRealm(ledger, {
    authority: { reconcile },
    activeGM: () => ({ id: elected, isGM: true }),
  });
  await companion.recover();
  const reason = () => companion.recoveryStatus().refusedRelease?.reason ?? null;
  companion.recoveryStatus().refusedRelease.reason = 'changed';
  assert.equal(reason(), 'claim-release-failed', 'each answer is a fresh copy');

  const claim = ledger.pages.get(JOURNAL_RUN_CLAIM_PAGE_ID);
  ledger.pages.delete(JOURNAL_RUN_CLAIM_PAGE_ID);
  assert.deepEqual(companion.recoveryStatus(), { retained: null, refusedRelease: null });
  assert.equal(companion.read(FIRST).operation.recovery.refusedRelease, null);
  const { requests } = ledger.getFlag('fabricate', AUTHORITY_STATE_FLAG);
  requests.other = { ...requests.retained, operationId: SECOND, claimId: 'other' };
  const other = { journalRunClaimId: 'other', journalRunRequestId: 'other' };
  const otherClaim = page(JOURNAL_RUN_CLAIM_PAGE_ID, { fabricate: other });
  ledger.pages.set(JOURNAL_RUN_CLAIM_PAGE_ID, otherClaim);
  assert.deepEqual(companion.recoveryStatus(), { retained: SECOND, refusedRelease: null });
  ledger.pages.set(JOURNAL_RUN_CLAIM_PAGE_ID, claim);
  assert.equal(reason(), 'claim-release-failed');

  await companion.recover();
  assert.equal(reconcile.mock.callCount(), 1, 'a spent release is not attempted again');
  elected = 'other';
  await companion.recover();
  assert.equal(reason(), 'claim-release-failed', 'kept across a loss while its claim is there');
  elected = 'gm';
  await companion.recover();
  assert.equal(reconcile.mock.callCount(), 2, 'the gain forgot what was attempted');
  assert.equal(reason(), null);
});
