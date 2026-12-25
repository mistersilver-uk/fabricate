import assert from 'node:assert/strict';
import test from 'node:test';

import { nextCommandRecord } from '../src/systems/companionOperationDispositions.js';
import { deriveNonterminalState } from '../src/systems/companionOperationEvidence.js';
import {
  COMPANION_COMMAND_AUDIT_MAX,
  CompanionOperationRecordError,
  commandCompanionOperationRecord,
  companionCommandRefusal,
  completeCompanionOperationRecord,
  createCompanionOperationRecord,
  deriveCompanionEffectPhase,
  observeCompanionOperationRecord,
  transitionCompanionOperationEffect,
} from '../src/systems/companionOperationRecord.js';

import {
  FAILURE,
  INTENT,
  evidenceOf,
  replayDueEvidence,
  subwrite,
  waiveEntry,
} from './helpers/companionEffectEvidence.js';

const OPERATION_ID = 'AbCdEfGhIjKlMn01';
const TRANSITION = 'INVALID_COMPANION_EFFECT_TRANSITION';
const STALE = 'COMPANION_OPERATION_STALE_REVISION';
const REASON = 'Checked the hero sheet';
const KINDS = {
  credit: 'currencyCredit',
  take: 'pooledHoldingsConsume',
  project: 'consumerEffect',
};
const LANDED = Object.freeze({ status: 'landed', receipt: { itemUuid: 'Actor.hero.Item.ore' } });

/** A valid observed record whose effects, in order, hold `slots`; `gated` needs a pending decision. */
function recordOf(slots, { audit = [], revision = 3 } = {}) {
  const ids = Object.keys(slots);
  const plan = {
    schemaVersion: 1,
    source: { namespace: 'fabricate-premium', occurrenceId: 'activity-1', kind: 'resolution' },
    decisions: [{ decisionId: 'check', kind: 'roll', payload: null }],
    effects: ids.map((effectId) => ({
      effectId,
      kind: KINDS[effectId] ?? 'componentAward',
      payload: null,
      requiresDecisionIds: effectId === 'gated' ? ['check'] : [],
    })),
  };
  const record = createCompanionOperationRecord({ operationId: OPERATION_ID, plan }, 100);
  record.revision = revision;
  record.updatedAt = 110;
  const waived = ids.filter((effectId) => slots[effectId].phase === 'waived');
  record.audit = waived.length > 0 ? [...audit, waiveEntry(waived, revision)] : audit;
  record.effectStates = ids.map((effectId) => ({ effectId, waiver: null, ...slots[effectId] }));
  record.state = deriveNonterminalState(record);
  return observeCompanionOperationRecord(record);
}

function slotOf(evidence) {
  return { phase: deriveCompanionEffectPhase(evidence), evidence };
}

const PENDING = Object.freeze({ phase: 'pending', evidence: null });
const effectFailure = (failure = { reason: 'actorNotFound', detail: null }) =>
  slotOf({ evidenceVersion: 1, replayClass: null, failure, subwrites: [] });

function takeSlot(phase, detail) {
  const failure = { reason: 'ledgerMismatch', detail };
  const evidence = evidenceOf([]);
  evidence.replayClass = 'structuredObserved';
  evidence.subwrites = [subwrite(phase, 'take', { failure })];
  return slotOf(evidence);
}

const takeDetail = (rolledBack) => ({ message: null, rolledBack, rows: [], unconfirmed: [] });

let sent = 0;
function commandFor(record, fields) {
  sent += 1;
  return {
    operationId: OPERATION_ID,
    commandId: `Cmd${String(sent).padStart(13, '0')}`,
    requestId: `request-${sent}`,
    expectedRevision: record.revision,
    userId: 'gm-1',
    at: 500,
    ...fields,
  };
}

const retry = (record, effectId) => commandFor(record, { command: 'retry', effectId });
const waive = (record, effectIds) =>
  commandFor(record, { command: 'waive', effectIds, reason: REASON });
const attest = (record, attested, inspection, fields = {}) =>
  commandFor(record, {
    command: 'attest',
    effectId: 'award',
    subwriteId: 'r0.a0',
    attested,
    reason: REASON,
    inspection,
    ...fields,
  });

function refuses(fn, code = TRANSITION) {
  assert.throws(
    fn,
    (error) => error instanceof CompanionOperationRecordError && error.code === code
  );
}

function expectRefusal(record, input, code) {
  assert.equal(companionCommandRefusal(record, input), code);
}

/** Apply `input`, asserting the one revision, the one audit entry and the unchanged plan. */
function applied(record, input) {
  const before = structuredClone(record);
  const next = commandCompanionOperationRecord(record, input);
  assert.deepEqual(record, before, 'the input record is not mutated');
  assert.equal(next.revision, record.revision + 1);
  assert.equal(next.updatedAt, input.at);
  assert.deepEqual(next.plan, record.plan);
  assert.equal(next.audit.length, record.audit.length + 1);
  assert.deepEqual(next.audit.slice(0, -1), record.audit);
  const entry = next.audit.at(-1);
  assert.equal(entry.commandId, input.commandId);
  assert.equal(entry.requestId, input.requestId);
  assert.equal(entry.userId, input.userId);
  assert.equal(entry.revision, next.revision);
  return { next, entry };
}

test('a known command id answers by request id and body before the revision is checked', () => {
  const failed = recordOf({ award: effectFailure(), other: effectFailure() });
  const first = retry(failed, 'award');
  const { next } = applied(failed, first);
  const stale = { ...first, expectedRevision: failed.revision };
  expectRefusal(next, stale, 'request-already-applied');
  const resend = { ...stale, requestId: 'request-resend' };
  expectRefusal(next, resend, 'duplicate');
  expectRefusal(next, { ...resend, expectedRevision: next.revision }, 'duplicate');
  expectRefusal(next, { ...resend, effectId: 'other' }, 'command-id-conflict');
  const attestResend = { ...resend, command: 'attest', subwriteId: 'r0.a0', attested: 'applied' };
  expectRefusal(next, attestResend, 'command-id-conflict');
  for (const repeated of [stale, resend]) refuses(() => nextCommandRecord(next, repeated));
  expectRefusal(next, retry(failed, 'other'), 'stale');
  refuses(() => nextCommandRecord(next, retry(failed, 'other')), STALE);
});

test('an attestation resend compares its command, effect, subwrite and outcome, not its reason', () => {
  const review = recordOf({ award: slotOf(evidenceOf(['uncertain', 'uncertain'])) });
  const first = attest(review, 'applied', { status: 'unproven', receipt: null });
  const { next } = applied(review, first);
  const resend = { ...first, requestId: 'request-resend', reason: 'Another reason' };
  expectRefusal(next, resend, 'duplicate');
  for (const changed of [{ subwriteId: 'r0.a1' }, { attested: 'notApplied' }]) {
    expectRefusal(next, { ...resend, ...changed }, 'command-id-conflict');
  }
  const waived = applied(next, waive(next, ['award'])).next;
  const waiveEntry = waived.audit.at(-1);
  const waiveResend = {
    ...waive(waived, ['award']),
    commandId: waiveEntry.commandId,
    requestId: 'request-again',
  };
  expectRefusal(waived, waiveResend, 'duplicate');
});

test('record refusals follow the stated order and cap only retry and attest', () => {
  const done = completeCompanionOperationRecord(
    recordOf({ award: slotOf(evidenceOf(['applied'])) }),
    { expectedRevision: 3, at: 200 }
  );
  for (const input of [
    retry(done, 'award'),
    waive(done, ['award']),
    attest(done, 'applied', undefined),
  ]) {
    expectRefusal(done, input, 'terminal');
  }

  const awaiting = recordOf({ gated: PENDING });
  assert.equal(awaiting.state, 'awaitingDecision');
  expectRefusal(awaiting, retry(awaiting, 'gated'), 'awaiting-decision');
  expectRefusal(awaiting, attest(awaiting, 'applied', undefined), 'awaiting-decision');

  const inFlight = recordOf({ award: effectFailure(), busy: slotOf(evidenceOf(['applying'])) });
  expectRefusal(inFlight, retry(inFlight, 'award'), 'in-flight');
  expectRefusal(inFlight, attest(inFlight, 'applied', undefined), 'in-flight');
  expectRefusal(inFlight, waive(inFlight, ['award']), null);

  let full = recordOf({ award: effectFailure(), other: effectFailure() });
  full = applied(full, waive(full, ['other'])).next;
  for (let count = 0; count < COMPANION_COMMAND_AUDIT_MAX; count += 1) {
    const pending = applied(full, retry(full, 'award')).next;
    full = transitionCompanionOperationEffect(pending, {
      effectId: 'award',
      subwriteId: null,
      expectedRevision: pending.revision,
      at: 501,
      change: { type: 'effectFailure', failure: { reason: 'actorNotFound', detail: null } },
    });
  }
  expectRefusal(full, retry(full, 'award'), 'audit-full');
  expectRefusal(full, attest(full, 'applied', undefined), 'audit-full');
  const { next } = applied(full, waive(full, ['award']));
  assert.equal(next.effectStates[0].phase, 'waived');

  const failed = recordOf({ award: effectFailure() });
  expectRefusal(failed, retry(failed, 'missing'), 'unknown-effect');
  expectRefusal(failed, waive(failed, ['award', 'missing']), 'unknown-effect');
  const review = recordOf({ award: slotOf(evidenceOf(['uncertain'])) });
  const unknown = attest(review, 'applied', undefined, { subwriteId: 'r9.a9' });
  expectRefusal(review, unknown, 'unknown-subwrite');
  expectRefusal(review, attest(review, 'applied', undefined, { effectId: 'x' }), 'unknown-effect');
});

test('retry returns an effect that failed whole to pending and records what it discarded', () => {
  for (const [effectId, slots] of [
    ['award', { award: effectFailure() }],
    ['take', { take: effectFailure({ reason: 'invalidPayload', detail: 'actorUuids' }) }],
  ]) {
    const record = recordOf(slots);
    const { next, entry } = applied(record, retry(record, effectId));
    assert.deepEqual(next.effectStates[0], {
      effectId,
      phase: 'pending',
      evidence: null,
      waiver: null,
    });
    assert.equal(next.state, 'pending');
    assert.deepEqual(entry.effectIds, [effectId]);
    assert.deepEqual(entry.discarded, [
      {
        effectId,
        subwriteId: null,
        reason: slots[effectId].evidence.failure.reason,
        attestation: null,
      },
    ]);
    assert.equal(entry.reason, null);
  }
  const blank = recordOf({ award: effectFailure({ reason: ' ', detail: null }) });
  assert.equal(applied(blank, retry(blank, 'award')).entry.discarded[0].reason, null);
});

test('retry of a partly applied effect resets only its known-failure subwrites', () => {
  const partial = evidenceOf(['applied', 'knownFailure', 'applied', 'knownFailure']);
  const record = recordOf({ award: slotOf(partial) });
  assert.equal(record.effectStates[0].phase, 'knownFailure');
  const { next, entry } = applied(record, retry(record, 'award'));
  const subwrites = next.effectStates[0].evidence.subwrites;
  assert.equal(next.effectStates[0].phase, 'applying');
  assert.deepEqual(subwrites[0], partial.subwrites[0], 'an applied receipt is byte-equal');
  assert.deepEqual(subwrites[2], partial.subwrites[2]);
  for (const index of [1, 3]) {
    assert.deepEqual(subwrites[index], subwrite('pending', `r0.a${index}`));
  }
  assert.deepEqual(
    entry.discarded.map(({ subwriteId }) => subwriteId),
    ['r0.a1', 'r0.a3']
  );
  expectRefusal(next, retry(next, 'award'), 'not-known-failure');

  const allFailed = recordOf({ award: slotOf(evidenceOf(['knownFailure', 'knownFailure'])) });
  const reset = applied(allFailed, retry(allFailed, 'award'));
  assert.deepEqual(reset.next.effectStates[0], { ...PENDING, effectId: 'award', waiver: null });
  assert.equal(reset.entry.discarded.length, 2);
});

test('retry refuses an effect that is not a known failure', () => {
  for (const slot of [
    slotOf(evidenceOf(['uncertain'])),
    slotOf(evidenceOf(['applied'])),
    slotOf(evidenceOf(['applied', 'pending'])),
    { phase: 'waived', evidence: null, waiver: { userId: 'gm-1', at: 1, reason: REASON } },
  ]) {
    const record = recordOf({ award: slot, rest: effectFailure() });
    expectRefusal(record, retry(record, 'award'), 'not-known-failure');
  }
  const pending = recordOf({ award: PENDING });
  expectRefusal(pending, retry(pending, 'award'), 'not-known-failure');
});

test('retry admits a known-failure take only once nothing it took is outstanding', () => {
  const eligible = [takeSlot('knownFailure', takeDetail(true))];
  const attested = takeSlot('knownFailure', null);
  attested.evidence.subwrites[0].failure = {
    reason: 'attestedNotApplied',
    detail: { attestation: { userId: 'gm-1', at: 1, reason: REASON }, prior: FAILURE },
  };
  eligible.push(slotOf(attested.evidence));
  for (const slot of eligible) {
    const record = recordOf({ take: slot });
    expectRefusal(record, retry(record, 'take'), null);
  }
  for (const detail of [null, takeDetail(false), 'refused']) {
    const record = recordOf({ take: takeSlot('knownFailure', detail) });
    expectRefusal(record, retry(record, 'take'), 'take-not-rolled-back');
  }
});

test('attest applied stores the inspection receipt when it landed, and the attestation otherwise', () => {
  const review = recordOf({ award: slotOf(evidenceOf(['uncertain'])) });
  const before = structuredClone(review);
  const operator = { status: 'landed', receipt: { '-=placed': 1 } };
  refuses(() => commandCompanionOperationRecord(review, attest(review, 'applied', operator)));
  assert.deepEqual(review, before);
  const proven = applied(review, attest(review, 'applied', LANDED));
  const settled = proven.next.effectStates[0].evidence.subwrites[0];
  assert.equal(settled.phase, 'applied');
  assert.deepEqual(settled.receipt, LANDED.receipt);
  assert.equal(settled.failure, null);
  assert.deepEqual(settled.intent, INTENT);
  assert.equal(proven.entry.reason, REASON);
  assert.equal(proven.entry.attested, 'applied');
  assert.equal(proven.entry.subwriteId, 'r0.a0');
  assert.equal(proven.next.state, 'pending');

  for (const status of ['marked', 'unproven', 'unavailable', 'none']) {
    const input = attest(review, 'applied', { status, receipt: null });
    const { next, entry } = applied(review, input);
    assert.deepEqual(next.effectStates[0].evidence.subwrites[0].receipt, {
      attestation: { userId: input.userId, at: input.at, reason: input.reason },
      prior: FAILURE,
    });
    assert.equal(entry.reason, null, 'the reason is stored once, in the attestation');
  }
});

test('attest notApplied settles a known failure that a retry then reruns', () => {
  const review = recordOf({ award: slotOf(evidenceOf(['applied', 'uncertain'])) });
  const unstamped = attest(
    review,
    'notApplied',
    { status: 'none', receipt: null },
    { subwriteId: 'r0.a1', userId: ' ' }
  );
  expectRefusal(review, unstamped, null);
  refuses(() => commandCompanionOperationRecord(review, unstamped));
  const input = attest(
    review,
    'notApplied',
    { status: 'unproven', receipt: null },
    { subwriteId: 'r0.a1' }
  );
  const { next, entry } = applied(review, input);
  const attestation = { userId: input.userId, at: input.at, reason: input.reason };
  const settled = next.effectStates[0].evidence.subwrites[1];
  assert.equal(settled.phase, 'knownFailure');
  assert.deepEqual(settled.failure, {
    reason: 'attestedNotApplied',
    detail: { attestation, prior: FAILURE },
  });
  assert.equal(entry.reason, null);
  assert.equal(next.state, 'failed');

  const rerun = applied(next, retry(next, 'award'));
  assert.deepEqual(rerun.next.effectStates[0].evidence.subwrites[1], subwrite('pending', 'r0.a1'));
  assert.deepEqual(
    rerun.next.effectStates[0].evidence.subwrites[0],
    review.effectStates[0].evidence.subwrites[0]
  );
  assert.deepEqual(rerun.entry.discarded, [
    { effectId: 'award', subwriteId: 'r0.a1', reason: 'attestedNotApplied', attestation },
  ]);
});

test('attest refuses a subwrite that is not uncertain in a review-required effect', () => {
  const uncertain = evidenceOf(['uncertain']);
  const waiver = { userId: 'gm-1', at: 1, reason: REASON };
  for (const slots of [
    {
      award: { phase: 'waived', evidence: uncertain, waiver },
      rest: slotOf(evidenceOf(['uncertain'])),
    },
    { award: slotOf(evidenceOf(['applied', 'uncertain'])) },
    { award: slotOf(evidenceOf(['knownFailure', 'applied'])) },
  ]) {
    const record = recordOf(slots);
    for (const attested of ['applied', 'notApplied']) {
      const input = attest(record, attested, { status: 'unproven', receipt: null });
      expectRefusal(record, input, 'not-uncertain');
      refuses(() => nextCommandRecord(record, input));
    }
  }
});

test('attest notApplied is refused for a replayed subwrite and a take not rolled back', () => {
  const replayed = replayDueEvidence();
  replayed.subwrites[0].replays = [{ failure: replayed.subwrites[0].failure, at: 1 }];
  const credit = recordOf({ credit: slotOf(replayed) });
  const fields = { effectId: 'credit', subwriteId: 'r0.a0' };
  const none = { status: 'none', receipt: null };
  expectRefusal(credit, attest(credit, 'notApplied', none, fields), 'replayed-subwrite');
  expectRefusal(credit, attest(credit, 'applied', none, fields), null);

  const takeFields = { effectId: 'take', subwriteId: 'take' };
  for (const detail of [null, takeDetail(false)]) {
    const take = recordOf({ take: takeSlot('uncertain', detail) });
    const input = attest(take, 'notApplied', none, takeFields);
    expectRefusal(take, input, 'take-not-rolled-back');
  }
  const rolledBack = recordOf({ take: takeSlot('uncertain', takeDetail(true)) });
  const { next } = applied(rolledBack, attest(rolledBack, 'notApplied', none, takeFields));
  expectRefusal(next, retry(next, 'take'), null);
});

test('the inspection refuses notApplied when it proves the write or could not judge it', () => {
  const review = recordOf({ award: slotOf(evidenceOf(['uncertain'])) });
  const answers = [
    [LANDED, 'proven-applied'],
    [{ status: 'marked', receipt: null }, 'proven-applied'],
    [{ status: 'unavailable', receipt: null }, 'probe-unavailable'],
    [{ status: 'unknown', receipt: null }, 'probe-unavailable'],
    [{ status: 'unproven', receipt: null }, null],
    [{ status: 'none', receipt: null }, null],
  ];
  for (const [inspection, code] of answers) {
    const input = attest(review, 'notApplied', inspection);
    expectRefusal(review, input, code);
  }
  const uninspected = attest(review, 'notApplied', undefined);
  expectRefusal(review, uninspected, null);
  refuses(() => nextCommandRecord(review, uninspected));
  refuses(() => nextCommandRecord(review, attest(review, 'applied', undefined)));
  const unknown = attest(review, 'maybe', { status: 'unproven', receipt: null });
  const [read] = nextCommandRecord(review, unknown).effectStates[0].evidence.subwrites;
  assert.equal(read.phase, 'knownFailure', 'an unknown outcome reads as notApplied');
});

test('one waive omits every unapplied effect it names, keeping their evidence as stored', () => {
  const resumable = slotOf(evidenceOf(['applied', 'pending']));
  const review = slotOf(evidenceOf(['applied', 'uncertain']));
  const record = recordOf({
    award: slotOf(evidenceOf(['applied'])),
    failed: effectFailure(),
    review,
    resumable,
    gated: PENDING,
  });
  const ids = ['failed', 'review', 'resumable', 'gated'];
  const input = waive(record, ids);
  const { next, entry } = applied(record, input);
  const waiver = { userId: input.userId, at: input.at, reason: input.reason };
  for (const index of ids.keys()) {
    const before = record.effectStates[index + 1];
    assert.deepEqual(next.effectStates[index + 1], { ...before, phase: 'waived', waiver });
  }
  assert.deepEqual(next.effectStates[0], record.effectStates[0]);
  assert.deepEqual(entry.effectIds, ids);
  assert.equal(entry.reason, null, 'the reason is stored once, in the waiver');
  assert.equal(entry.discarded, null);

  const completed = completeCompanionOperationRecord(next, {
    expectedRevision: next.revision,
    at: 600,
  });
  assert.equal(completed.state, 'completedWithOmissions');
  for (const effectId of ids) {
    expectRefusal(next, retry(next, effectId), 'not-known-failure');
  }
});

test('waive refuses an applied, waived or in-flight effect', () => {
  const waiver = { userId: 'gm-1', at: 1, reason: REASON };
  for (const slot of [
    slotOf(evidenceOf(['applied'])),
    { phase: 'waived', evidence: null, waiver },
    slotOf(evidenceOf(['applied', 'applying'])),
    { phase: 'applying', evidence: null },
  ]) {
    const record = recordOf({ award: slot, rest: effectFailure() });
    const input = waive(record, ['rest', 'award']);
    expectRefusal(record, input, 'not-waivable');
    refuses(() => nextCommandRecord(record, input));
  }
});

test('waive takes an applying subwrite only when its consumer handler is named unregistered', () => {
  const record = recordOf({ project: slotOf(evidenceOf(['applying'])), rest: effectFailure() });
  const registered = waive(record, ['project', 'rest']);
  expectRefusal(record, registered, 'not-waivable');
  expectRefusal(record, { ...registered, unregistered: ['rest'] }, 'not-waivable');
  const input = { ...registered, unregistered: ['project'] };
  const { next } = applied(record, input);
  assert.deepEqual(next.effectStates[0].evidence, record.effectStates[0].evidence);
  const completed = completeCompanionOperationRecord(next, {
    expectedRevision: next.revision,
    at: 600,
  });
  assert.equal(completed.state, 'completedWithOmissions');
  const [uncertain] = completed.outcome.effects[0].uncertain;
  assert.deepEqual(uncertain, { subwriteId: 'r0.a0', failure: null });

  const unstarted = recordOf({ project: { phase: 'applying', evidence: null } });
  const named = { ...waive(unstarted, ['project']), unregistered: ['project'] };
  expectRefusal(unstarted, named, 'not-waivable');
});
