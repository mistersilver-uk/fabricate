import assert from 'node:assert/strict';
import test from 'node:test';

import { nextEffectTransition } from '../src/systems/companionOperationEvidence.js';
import {
  COMPANION_REPLAY_CLASSES,
  CompanionOperationRecordError,
  completeCompanionOperationRecord,
  createCompanionOperationRecord,
  deriveCompanionEffectPhase,
  hasInFlightCompanionEffect,
  hasReplayableCompanionMacro,
  observeCompanionOperationRecord,
  transitionCompanionOperationEffect,
} from '../src/systems/companionOperationRecord.js';
import {
  FAILURE,
  INTENT,
  RECEIPT,
  TARGET,
  THREW,
  evidenceOf,
  replayDueEvidence,
  subwrite,
  waiveEntry,
} from './helpers/companionEffectEvidence.js';

const OPERATION_ID = 'AbCdEfGhIjKlMn01';
const TRANSITION = 'INVALID_COMPANION_EFFECT_TRANSITION';
const GRANT = 'recipeKnowledgeGrant';
const SKELETON = {
  replayClass: 'structuredMarker',
  subwrites: ['r0.a0', 'r0.a1', 'r0.a2'].map((subwriteId) => ({ subwriteId, target: TARGET })),
};

function plan({ effects = ['award'], decisionBound = false, kind = 'componentAward' } = {}) {
  return {
    schemaVersion: 1,
    source: { namespace: 'fabricate-premium', occurrenceId: 'activity-1', kind: 'resolution' },
    decisions: decisionBound ? [{ decisionId: 'check', kind: 'roll', payload: null }] : [],
    effects: effects.map((effectId) => ({
      effectId,
      kind,
      payload: { systemId: 'sys' },
      requiresDecisionIds: decisionBound ? ['check'] : [],
    })),
  };
}

function accepted(options) {
  return createCompanionOperationRecord({ operationId: OPERATION_ID, plan: plan(options) }, 100);
}

/** A record at its first revision whose first effect holds `evidence`, observed as valid or thrown. */
function withEvidence(evidence, { phase = deriveCompanionEffectPhase(evidence), effects, kind } = {}) {
  const record = accepted({ effects, kind });
  record.revision = 1;
  record.updatedAt = 110;
  record.effectStates[0] = { effectId: record.effectStates[0].effectId, phase, evidence, waiver: null };
  const next = { ...record, state: phaseState(record) };
  return next;
}

function phaseState(record) {
  const phases = record.effectStates.map(({ phase }) => phase);
  if (phases.includes('reviewRequired')) return 'reviewRequired';
  if (phases.includes('knownFailure')) return 'failed';
  return 'pending';
}

function step(record, change, { effectId = 'award', subwriteId = 'r0.a0', at = 200 } = {}) {
  return transitionCompanionOperationEffect(record, {
    effectId,
    subwriteId,
    expectedRevision: record.revision,
    at,
    change,
  });
}

function refuses(fn, code = TRANSITION) {
  assert.throws(fn, (error) => error instanceof CompanionOperationRecordError && error.code === code);
}

function invalidRecord(record) {
  refuses(() => observeCompanionOperationRecord(record), 'INVALID_COMPANION_OPERATION_RECORD');
}

test('the replay-class set is closed and each v1 subwrite phase has one valid pairing', () => {
  assert.deepEqual(COMPANION_REPLAY_CLASSES, [
    'structuredMarker',
    'structuredObserved',
    'idempotentKey',
    'opaqueMacro',
  ]);
  for (const replayClass of COMPANION_REPLAY_CLASSES) {
    const record = withEvidence(evidenceOf(['applied'], replayClass));
    assert.deepEqual(observeCompanionOperationRecord(record), record);
  }
  for (const phases of [['pending', 'applying'], ['applied'], ['knownFailure'], ['uncertain']]) {
    const record = withEvidence(evidenceOf(phases));
    assert.deepEqual(observeCompanionOperationRecord(record).effectStates[0], record.effectStates[0]);
  }
  const knownWithoutIntent = evidenceOf(['applied'], 'idempotentKey');
  knownWithoutIntent.subwrites[0] = subwrite('applied', 'r0.k0', {
    intent: null,
    receipt: { result: 'alreadyKnown' },
  });
  observeCompanionOperationRecord(withEvidence(knownWithoutIntent, { kind: GRANT }));
  invalidRecord(withEvidence(knownWithoutIntent, { kind: 'consumerEffect' }));
  const refusedBeforeIntent = evidenceOf(['knownFailure']);
  refusedBeforeIntent.subwrites[0].intent = null;
  observeCompanionOperationRecord(withEvidence(refusedBeforeIntent));
  const effectFailure = { evidenceVersion: 1, replayClass: null, failure: FAILURE, subwrites: [] };
  assert.equal(observeCompanionOperationRecord(withEvidence(effectFailure)).state, 'failed');
});

test('evidence that breaks its shape, pairing or phase fails closed', () => {
  const cases = [];
  const variant = (mutate, phases = ['applied'], replayClass = 'structuredMarker') => {
    const evidence = evidenceOf(phases, replayClass);
    mutate(evidence);
    cases.push(withEvidence(evidence, { phase: phaseOf(phases) }));
  };
  variant((evidence) => delete evidence.failure);
  variant((evidence) => (evidence.extra = true));
  variant((evidence) => (evidence.evidenceVersion = 2));
  variant((evidence) => (evidence.replayClass = 'marker'));
  variant((evidence) => (evidence.replayClass = null));
  variant((evidence) => (evidence.subwrites = []));
  variant((evidence) => (evidence.failure = FAILURE));
  variant((evidence) => delete evidence.subwrites[0].receipt);
  variant((evidence) => (evidence.subwrites[0].subwriteId = ' '));
  variant((evidence) => (evidence.subwrites[0].target = null));
  variant((evidence) => (evidence.subwrites[0].phase = 'done'));
  variant((evidence) => evidence.subwrites.push(structuredClone(evidence.subwrites[0])));
  variant((evidence) => (evidence.subwrites[0].receipt = null));
  variant((evidence) => (evidence.subwrites[0].failure = FAILURE));
  variant((evidence) => (evidence.subwrites[0].intent = null));
  variant(
    (evidence) => Object.assign(evidence.subwrites[0], { intent: null, receipt: { result: 'x' } }),
    ['applied'],
    'idempotentKey'
  );
  variant(
    (evidence) =>
      Object.assign(evidence.subwrites[0], { intent: null, receipt: { result: 'alreadyKnown' } }),
    ['applied'],
    'structuredMarker'
  );
  variant((evidence) => (evidence.subwrites[0].intent = INTENT), ['pending', 'applying']);
  variant((evidence) => (evidence.subwrites[1].intent = null), ['pending', 'applying']);
  variant((evidence) => (evidence.subwrites[1].receipt = RECEIPT), ['pending', 'applying']);
  variant((evidence) => (evidence.subwrites[0].failure = null), ['knownFailure']);
  variant((evidence) => (evidence.subwrites[0].receipt = RECEIPT), ['knownFailure']);
  variant((evidence) => (evidence.subwrites[0].intent = null), ['uncertain']);
  variant((evidence) => (evidence.subwrites[0].failure = null), ['uncertain']);
  variant((evidence) => (evidence.subwrites[0].intent = 'create'), ['uncertain']);
  cases.push(withEvidence(evidenceOf(['applied', 'pending']), { phase: 'applied' }));
  cases.push(withEvidence(evidenceOf(['uncertain']), { phase: 'knownFailure' }));

  const pendingWithEvidence = accepted();
  pendingWithEvidence.effectStates[0].evidence = evidenceOf(['pending']);
  cases.push(pendingWithEvidence);

  const twoApplying = withEvidence(evidenceOf(['applying']), { effects: ['award', 'coin'] });
  twoApplying.effectStates[1] = {
    effectId: 'coin',
    phase: 'applying',
    evidence: evidenceOf(['applying']),
    waiver: null,
  };
  cases.push(twoApplying);

  for (const record of cases) invalidRecord(record);
});

test('a dotted key anywhere under target, intent, receipt or failure fails closed', () => {
  const dotted = { 'system.currency.gp': 4 };
  const cases = [
    ['applying', 'intent', { ...INTENT, postValues: dotted }],
    ['applying', 'intent', { ...INTENT, postValues: [{ path: 'p', value: dotted }] }],
    ['applied', 'receipt', { ...RECEIPT, nested: { deeper: dotted } }],
    ['applied', 'target', { ...TARGET, 'a.b': 1 }],
    ['knownFailure', 'failure', { ...FAILURE, detail: dotted }],
  ];
  for (const [phase, field, value] of cases) {
    const evidence = evidenceOf([phase]);
    evidence.subwrites[0][field] = value;
    invalidRecord(withEvidence(evidence, { phase: phaseOf([phase]) }));
  }
  const failed = { evidenceVersion: 1, replayClass: null, failure: dotted, subwrites: [] };
  invalidRecord(withEvidence(failed, { phase: 'knownFailure' }));

  const listed = evidenceOf(['applying']);
  listed.subwrites[0].intent = { ...INTENT, postValues: [{ path: 'system.currency.gp', value: 4 }] };
  assert.doesNotThrow(() => observeCompanionOperationRecord(withEvidence(listed)));
});

test('a key starting with a Foundry operator anywhere under evidence fails closed', () => {
  for (const key of ['-=quantity', '==flags']) {
    const operator = { [key]: null };
    const cases = [
      ['applying', 'intent', { ...INTENT, nested: [operator] }],
      ['applied', 'receipt', { ...RECEIPT, ...operator }],
      ['applied', 'target', { ...TARGET, ...operator }],
      ['knownFailure', 'failure', { ...FAILURE, detail: { prior: operator } }],
    ];
    for (const [phase, field, value] of cases) {
      const evidence = evidenceOf([phase]);
      evidence.subwrites[0][field] = value;
      invalidRecord(withEvidence(evidence, { phase: phaseOf([phase]) }));
    }
    const failed = { evidenceVersion: 1, replayClass: null, failure: operator, subwrites: [] };
    invalidRecord(withEvidence(failed, { phase: 'knownFailure' }));
    const replayed = replayDueEvidence();
    replayed.subwrites[0].replays = [{ at: 1, failure: { ...THREW, ...operator } }];
    invalidRecord(withEvidence(replayed, { kind: 'currencyCredit' }));
  }
  const inner = evidenceOf(['applied']);
  inner.subwrites[0].receipt = { ...RECEIPT, note: 'a-=b', 'x==y': 1 };
  assert.doesNotThrow(() => observeCompanionOperationRecord(withEvidence(inner)));
});

test('stored evidence holds sixteen levels, attested or not, and an empty key or one level more fails', () => {
  const nested = (levels) =>
    Array.from({ length: levels }).reduce((inner, _, at) => (at % 2 ? { inner } : [inner]), 1);
  const reads = (field, value) => {
    const evidence = evidenceOf([field === 'receipt' ? 'applied' : 'uncertain']);
    evidence.subwrites[0][field] = value;
    return () => observeCompanionOperationRecord(withEvidence(evidence));
  };
  const attestation = { userId: 'gm-1', at: 150, reason: 'I saw it' };
  const attested = (levels) => ({ attestation, prior: { ...THREW, detail: nested(levels) } });

  for (const value of [nested(16), attested(14)]) assert.doesNotThrow(reads('receipt', value));
  for (const value of [nested(17), attested(15)]) {
    assert.throws(reads('receipt', value), CompanionOperationRecordError);
  }
  assert.throws(reads('receipt', { a: { '': 1 } }), CompanionOperationRecordError);
});

test('an attested receipt or failure detail is exactly its stamp and prior failure', () => {
  const attestation = { userId: 'gm-1', at: 1, reason: 'Checked the hero sheet' };
  const attested = (detail) => {
    const receipt = evidenceOf(['applied']);
    receipt.subwrites[0].receipt = detail;
    const failure = evidenceOf(['knownFailure']);
    failure.subwrites[0].failure = { reason: 'attestedNotApplied', detail };
    return [withEvidence(receipt), withEvidence(failure)];
  };
  for (const record of attested({ attestation, prior: FAILURE })) {
    assert.doesNotThrow(() => observeCompanionOperationRecord(record));
  }
  for (const detail of [
    { attestation, prior: FAILURE, placed: 1 },
    { attestation: { ...attestation, reason: ' ' }, prior: FAILURE },
    { attestation: { ...attestation, userId: '' }, prior: FAILURE },
    { attestation: { ...attestation, at: null }, prior: FAILURE },
    { attestation: 7, prior: FAILURE },
    { attestation, prior: null },
  ]) {
    for (const record of attested(detail)) invalidRecord(record);
  }
});

test('a record whose effects are applied or waived completes with omissions', () => {
  const waiver = { userId: 'gm-1', at: 150, reason: 'Paid by hand' };
  const partial = evidenceOf(['applied', 'uncertain', 'knownFailure']);
  const record = accepted({ effects: ['award', 'credit', 'skipped'] });
  record.revision = 4;
  record.updatedAt = 150;
  record.state = 'pending';
  record.effectStates = [
    { effectId: 'award', phase: 'applied', evidence: evidenceOf(['applied']), waiver: null },
    { effectId: 'credit', phase: 'waived', evidence: partial, waiver },
    { effectId: 'skipped', phase: 'waived', evidence: null, waiver },
  ];
  record.audit = [waiveEntry(['credit', 'skipped'], 4)];
  const input = structuredClone(record);
  const completed = completeCompanionOperationRecord(record, { expectedRevision: 4, at: 300 });
  assert.deepEqual(record, input);
  assert.equal(completed.state, 'completedWithOmissions');
  assert.equal(completed.revision, 5);
  assert.deepEqual(completed.effectStates, record.effectStates, 'waived evidence is kept');
  const [award, credit, skipped] = completed.outcome.effects;
  assert.deepEqual(Object.keys(award), ['effectId', 'kind', 'subwrites']);
  assert.deepEqual(award.subwrites, [{ subwriteId: 'r0.a0', receipt: RECEIPT }]);
  assert.deepEqual(credit, {
    effectId: 'credit',
    kind: 'componentAward',
    subwrites: [{ subwriteId: 'r0.a0', receipt: RECEIPT }],
    uncertain: [{ subwriteId: 'r0.a1', failure: FAILURE }],
    waiver,
  });
  assert.deepEqual(skipped, {
    effectId: 'skipped',
    kind: 'componentAward',
    subwrites: [],
    uncertain: [],
    waiver,
  });
});

test('effect phase derivation follows the stated precedence', () => {
  const derive = (phases, failure = null) =>
    deriveCompanionEffectPhase({ ...evidenceOf(phases), failure });
  assert.equal(derive([], FAILURE), 'knownFailure');
  assert.equal(derive(['uncertain', 'knownFailure', 'pending']), 'reviewRequired');
  assert.equal(derive(['knownFailure', 'pending']), 'applying');
  assert.equal(derive(['applied', 'applying']), 'applying');
  assert.equal(derive(['applied', 'knownFailure']), 'knownFailure');
  assert.equal(derive(['applied', 'applied']), 'applied');
});

test('a partial award walks intent, receipt and known failure, keeping the record pending mid-run', () => {
  const start = accepted();
  const input = structuredClone(start);
  let record = step(start, { type: 'applying', intent: INTENT, skeleton: SKELETON });
  assert.deepEqual(start, input, 'the input record is not mutated');
  assert.equal(record.revision, 1);
  assert.equal(record.updatedAt, 200);
  assert.equal(record.acceptedAt, 100);
  assert.deepEqual(record.plan, start.plan);
  assert.equal(record.state, 'pending');
  assert.equal(record.effectStates[0].phase, 'applying');
  assert.deepEqual(
    record.effectStates[0].evidence.subwrites.map(({ phase }) => phase),
    ['applying', 'pending', 'pending']
  );
  assert.equal(hasInFlightCompanionEffect(record), true);

  record = step(record, { type: 'applied', receipt: RECEIPT }, { at: 201 });
  assert.equal(hasInFlightCompanionEffect(record), false, 'only pending subwrites remain');
  record = step(record, { type: 'applying', intent: INTENT }, { subwriteId: 'r0.a1' });
  record = step(record, { type: 'knownFailure', failure: FAILURE }, { subwriteId: 'r0.a1' });
  assert.equal(record.effectStates[0].phase, 'applying');
  assert.equal(record.state, 'pending', 'a failed subwrite with siblings pending is not failed yet');
  refuses(() => step(record, { type: 'knownFailure', failure: FAILURE }, { subwriteId: 'r0.a1' }));
  refuses(() =>
    step(record, { type: 'applying', intent: INTENT, skeleton: SKELETON }, { subwriteId: 'r0.a2' })
  );

  record = step(record, { type: 'applying', intent: INTENT }, { subwriteId: 'r0.a2' });
  record = step(record, { type: 'applied', receipt: RECEIPT }, { subwriteId: 'r0.a2', at: 250 });
  assert.equal(record.revision, 6);
  assert.equal(record.updatedAt, 250);
  assert.equal(record.effectStates[0].phase, 'knownFailure');
  assert.equal(record.state, 'failed');
  assert.deepEqual(
    record.effectStates[0].evidence.subwrites.map(({ subwriteId, phase }) => [subwriteId, phase]),
    [
      ['r0.a0', 'applied'],
      ['r0.a1', 'knownFailure'],
      ['r0.a2', 'applied'],
    ]
  );
  refuses(() => completeCompanionOperationRecord(record, { expectedRevision: 6, at: 300 }));
});

test('an uncertain subwrite rolls up to review and settled subwrites never change', () => {
  let record = step(accepted(), { type: 'applying', intent: INTENT, skeleton: SKELETON });
  const uncertain = step(record, { type: 'uncertain', failure: { detail: 'write threw' } });
  assert.equal(uncertain.effectStates[0].phase, 'reviewRequired');
  assert.equal(uncertain.state, 'reviewRequired');
  assert.equal(hasInFlightCompanionEffect(uncertain), false);

  record = step(record, { type: 'applied', receipt: RECEIPT });
  for (const change of [
    { type: 'applying', intent: INTENT },
    { type: 'applied', receipt: RECEIPT },
    { type: 'knownFailure', failure: FAILURE },
    { type: 'uncertain', failure: FAILURE },
  ]) {
    refuses(() => step(record, change));
  }
  refuses(() => step(uncertain, { type: 'applying', intent: INTENT }, { subwriteId: 'r0.a1' }));
});

test('refused transitions: ordering, skeleton, identity and change shape', () => {
  const pending = accepted({ effects: ['award', 'coin'] });
  const applying = step(pending, { type: 'applying', intent: INTENT, skeleton: SKELETON });
  const refusals = [
    () => step(pending, { type: 'applying', intent: INTENT }),
    () => step(applying, { type: 'applying', intent: INTENT, skeleton: SKELETON }),
    () => step(applying, { type: 'applying', intent: INTENT }, { subwriteId: 'r0.a1' }),
    () =>
      step(
        applying,
        { type: 'applying', intent: INTENT, skeleton: { ...SKELETON, subwrites: [] } },
        { effectId: 'coin' }
      ),
    () =>
      step(
        applying,
        { type: 'applying', intent: INTENT, skeleton: SKELETON },
        { effectId: 'coin' }
      ),
    () => step(pending, { type: 'applied', receipt: RECEIPT, skeleton: SKELETON }),
    () => step(pending, { type: 'uncertain', failure: FAILURE, skeleton: SKELETON }),
    () => step(applying, { type: 'uncertain', failure: FAILURE }, { subwriteId: 'r0.a1' }),
    () => step(applying, { type: 'effectFailure', failure: FAILURE }, { subwriteId: null }),
    () => step(pending, { type: 'effectFailure', failure: FAILURE }),
    () => step(applying, { type: 'waived', failure: FAILURE }),
    () => step(applying, { type: 'toString', failure: FAILURE }),
    () => step(applying, { type: 'applied', receipt: RECEIPT, extra: true }),
    () => step(applying, { type: 'applied' }),
    () => step(applying, { type: 'applied', receipt: null }),
    () => step(applying, { type: 'applied', receipt: RECEIPT }, { effectId: 'missing' }),
    () => step(applying, { type: 'applied', receipt: RECEIPT }, { subwriteId: 'r9.a9' }),
    () => step(applying, { type: 'applied', receipt: RECEIPT }, { at: Number.NaN }),
    () =>
      step(pending, {
        type: 'applying',
        intent: INTENT,
        skeleton: { replayClass: 'marker', subwrites: SKELETON.subwrites },
      }),
    () =>
      transitionCompanionOperationEffect(applying, {
        effectId: 'award',
        subwriteId: 'r0.a0',
        expectedRevision: 1,
        at: 1,
        change: { type: 'applied', receipt: RECEIPT },
        extra: true,
      }),
  ];
  for (const refusal of refusals) refuses(refusal);

  const legacy = withEvidence(null, { phase: 'applying', effects: ['award', 'coin'] });
  refuses(() =>
    step(legacy, { type: 'applying', intent: INTENT, skeleton: SKELETON }, { effectId: 'coin' })
  );

  const awaiting = accepted({ decisionBound: true });
  refuses(() => step(awaiting, { type: 'applying', intent: INTENT, skeleton: SKELETON }));
  refuses(() => step(awaiting, { type: 'effectFailure', failure: FAILURE }, { subwriteId: null }));
});

test('a moved revision is stale, and a terminal record cannot transition', () => {
  const record = step(accepted(), { type: 'applying', intent: INTENT, skeleton: SKELETON });
  refuses(
    () =>
      transitionCompanionOperationEffect(record, {
        effectId: 'award',
        subwriteId: 'r0.a0',
        expectedRevision: 0,
        at: 1,
        change: { type: 'applied', receipt: RECEIPT },
      }),
    'COMPANION_OPERATION_STALE_REVISION'
  );
  refuses(
    () => completeCompanionOperationRecord(record, { expectedRevision: 0, at: 1 }),
    'COMPANION_OPERATION_STALE_REVISION'
  );

  const single = {
    replayClass: 'structuredMarker',
    subwrites: [{ subwriteId: 'r0.a0', target: TARGET }],
  };
  let done = step(accepted(), { type: 'applying', intent: INTENT, skeleton: single });
  done = step(done, { type: 'applied', receipt: RECEIPT });
  const completed = completeCompanionOperationRecord(done, { expectedRevision: 2, at: 300 });
  assert.equal(completed.state, 'completed');
  assert.equal(completed.revision, 3);
  assert.equal(completed.updatedAt, 300);
  assert.deepEqual(completed.outcome, {
    schemaVersion: 1,
    effects: [
      {
        effectId: 'award',
        kind: 'componentAward',
        subwrites: [{ subwriteId: 'r0.a0', receipt: RECEIPT }],
      },
    ],
  });
  refuses(() => completeCompanionOperationRecord(completed, { expectedRevision: 3, at: 301 }));
  refuses(() => step(completed, { type: 'applied', receipt: RECEIPT }));
});

test('an already-known grant is applied from pending with no intent, only for an idempotent key', () => {
  const skeleton = { replayClass: 'idempotentKey', subwrites: [{ subwriteId: 'r0.k0', target: TARGET }] };
  const known = { type: 'applied', receipt: { result: 'alreadyKnown' }, skeleton };
  const record = step(accepted({ kind: GRANT }), known, { subwriteId: 'r0.k0' });
  refuses(() => step(accepted({ kind: 'consumerEffect' }), known, { subwriteId: 'r0.k0' }));
  assert.equal(record.effectStates[0].phase, 'applied');
  assert.deepEqual(record.effectStates[0].evidence.subwrites[0], {
    failure: null,
    intent: null,
    phase: 'applied',
    receipt: { result: 'alreadyKnown' },
    replays: [],
    subwriteId: 'r0.k0',
    target: TARGET,
  });

  refuses(() =>
    step(accepted({ kind: GRANT }), { ...known, skeleton: { ...skeleton, replayClass: 'structuredMarker' } }, {
      subwriteId: 'r0.k0',
    })
  );
  refuses(() =>
    step(accepted({ kind: GRANT }), { ...known, receipt: { result: 'granted' } }, { subwriteId: 'r0.k0' })
  );
});

test('a pre-flight refusal fails a pending effect whole, or one subwrite before its intent', () => {
  const failed = step(
    accepted(),
    { type: 'effectFailure', failure: { detail: 'unknown kind' } },
    { subwriteId: null }
  );
  assert.equal(failed.effectStates[0].phase, 'knownFailure');
  assert.deepEqual(failed.effectStates[0].evidence, {
    evidenceVersion: 1,
    failure: { detail: 'unknown kind' },
    replayClass: null,
    subwrites: [],
  });
  assert.equal(failed.state, 'failed');

  const refused = step(accepted(), { type: 'knownFailure', failure: FAILURE, skeleton: SKELETON });
  assert.equal(refused.effectStates[0].evidence.subwrites[0].intent, null);
  assert.equal(refused.effectStates[0].phase, 'applying');
});

test('in flight means a subwrite applying, or an applying effect with no readable evidence', () => {
  const legacy = withEvidence(null, { phase: 'applying' });
  assert.equal(hasInFlightCompanionEffect(observeCompanionOperationRecord(legacy)), true);
  assert.equal(hasInFlightCompanionEffect(accepted()), false);
  const between = withEvidence(evidenceOf(['applied', 'pending']));
  assert.equal(hasInFlightCompanionEffect(observeCompanionOperationRecord(between)), false);
  const resumed = step(between, { type: 'applying', intent: INTENT }, { subwriteId: 'r0.a1' });
  assert.equal(hasInFlightCompanionEffect(resumed), true);
});

function phaseOf(phases) {
  return deriveCompanionEffectPhase(evidenceOf(phases));
}

const REPLAY = { type: 'replay', intent: INTENT };
const credit = (evidence, options = {}) =>
  observeCompanionOperationRecord(withEvidence(evidence, { kind: 'currencyCredit', ...options }));
const replayed = (phase, entries = [{ failure: THREW, at: 150 }]) => {
  const evidence = evidenceOf([phase], 'opaqueMacro');
  evidence.subwrites[0].replays = structuredClone(entries);
  if (phase === 'uncertain') evidence.subwrites[0].failure = structuredClone(THREW);
  return evidence;
};

test('replays are valid only on a thrown macro credit replayed once', () => {
  for (const phase of ['applying', 'applied', 'uncertain']) credit(replayed(phase));
  const cases = [
    [replayed('applied', null)],
    [replayed('applied', [{ failure: THREW }])],
    [replayed('applied', [{ failure: THREW, at: '150' }])],
    [replayed('applied', [{ failure: null, at: 150 }])],
    [replayed('applied', [{ failure: { ...THREW, 'a.b': 1 }, at: 150 }])],
    [replayed('applied', [{ failure: { ...THREW, reason: 'macroIndeterminate' }, at: 150 }])],
    [
      replayed('applied', [
        { failure: THREW, at: 150 },
        { failure: THREW, at: 160 },
      ]),
    ],
    [replayed('knownFailure')],
    [{ ...replayed('applied'), replayClass: 'structuredMarker' }],
    [replayed('applied'), 'pooledHoldingsConsume'],
  ];
  for (const [evidence, kind = 'currencyCredit'] of cases) {
    invalidRecord(withEvidence(evidence, { kind }));
  }
  const pending = evidenceOf(['pending'], 'opaqueMacro');
  pending.subwrites[0].replays = [{ failure: THREW, at: 150 }];
  invalidRecord(withEvidence(pending, { kind: 'currencyCredit', phase: 'applying' }));
});

test('replay runs a thrown macro credit once more, recording what it failed with', () => {
  const due = credit(replayDueEvidence(['pending']));
  const reordered = Object.fromEntries(Object.entries(INTENT).toReversed());
  const next = step(due, { type: 'replay', intent: reordered }, { at: 250 });
  assert.deepEqual(next.effectStates[0].evidence.subwrites[0], {
    ...subwrite('applying'),
    replays: [{ failure: THREW, at: 250 }],
  });
  assert.equal(next.effectStates[0].phase, 'applying');
  assert.equal(next.state, 'pending');
  assert.equal(next.revision, due.revision + 1);

  const applied = step(next, { type: 'applied', receipt: RECEIPT });
  assert.deepEqual(applied.effectStates[0].evidence.subwrites[0].replays, [
    { failure: THREW, at: 250 },
  ]);
  const uncertain = step(next, { type: 'uncertain', failure: THREW });
  assert.equal(uncertain.state, 'reviewRequired');
  const knownFailure = { type: 'knownFailure', failure: FAILURE };
  refuses(() => step(next, knownFailure));
  refuses(() => nextEffectTransition(next, { ...input(next), change: knownFailure }));
  refuses(() => nextEffectTransition(uncertain, { ...input(uncertain), change: REPLAY }));
  refuses(() => step(uncertain, REPLAY));
});

test('replay refuses every record not due one, before and after re-observation', () => {
  const twoEffects = credit(replayDueEvidence(), { effects: ['award', 'other'] });
  twoEffects.effectStates[1] = {
    effectId: 'other',
    phase: 'applying',
    evidence: null,
    waiver: null,
  };
  const indeterminate = replayDueEvidence();
  indeterminate.subwrites[0].failure.reason = 'macroIndeterminate';
  const waived = withEvidence(replayDueEvidence(), { kind: 'currencyCredit', phase: 'waived' });
  waived.effectStates[0].waiver = { userId: 'gm', at: 105, reason: 'paid by hand' };
  waived.audit = [waiveEntry(['award'], 1)];
  const due = credit(replayDueEvidence(['pending', 'applied']));
  const cases = [
    [withEvidence(replayDueEvidence(), { kind: 'pooledHoldingsConsume' }), REPLAY],
    [
      withEvidence(
        { ...replayDueEvidence(), replayClass: 'structuredMarker' },
        { kind: 'currencyCredit' }
      ),
      REPLAY,
    ],
    [credit(indeterminate), REPLAY],
    [credit(replayed('uncertain')), REPLAY],
    [credit(replayDueEvidence(['uncertain'])), REPLAY],
    [due, REPLAY, 'r0.a1'],
    [due, REPLAY, 'r0.a2'],
    [observeCompanionOperationRecord(twoEffects), REPLAY],
    [due, { type: 'replay', intent: { ...INTENT, stackBefore: 9 } }],
    [due, { type: 'applying', intent: INTENT }, 'r0.a1'],
    [due, { ...REPLAY, skeleton: SKELETON }],
    [observeCompanionOperationRecord(waived), REPLAY],
  ];
  for (const [record, change, subwriteId = 'r0.a0'] of cases) {
    refuses(() => nextEffectTransition(record, { ...input(record, subwriteId), change }));
    refuses(() => step(record, change, { subwriteId }));
  }
});

test('a record may resume past review only when every review is a due macro replay', () => {
  const due = credit(replayDueEvidence(['pending']));
  assert.equal(hasReplayableCompanionMacro(due), true);
  const indeterminate = replayDueEvidence();
  indeterminate.subwrites[0].failure.reason = 'macroIndeterminate';
  const failedSibling = withEvidence(replayDueEvidence(), {
    kind: 'currencyCredit',
    effects: ['award', 'other'],
  });
  failedSibling.effectStates[1] = {
    effectId: 'other',
    phase: 'knownFailure',
    evidence: evidenceOf(['knownFailure']),
    waiver: null,
  };
  const inFlight = withEvidence(replayDueEvidence(), {
    kind: 'currencyCredit',
    effects: ['award', 'other'],
  });
  inFlight.effectStates[1] = { effectId: 'other', phase: 'applying', evidence: null, waiver: null };
  for (const record of [
    withEvidence(replayDueEvidence(), { kind: 'pooledHoldingsConsume' }),
    withEvidence(
      { ...replayDueEvidence(), replayClass: 'structuredMarker' },
      { kind: 'currencyCredit' }
    ),
    withEvidence(indeterminate, { kind: 'currencyCredit' }),
    withEvidence(replayed('uncertain'), { kind: 'currencyCredit' }),
    withEvidence(replayDueEvidence(['uncertain']), { kind: 'currencyCredit' }),
    { ...failedSibling, state: 'reviewRequired' },
    inFlight,
  ]) {
    assert.equal(hasReplayableCompanionMacro(observeCompanionOperationRecord(record)), false);
  }
});

function input(record, subwriteId = 'r0.a0') {
  return { effectId: 'award', subwriteId, expectedRevision: record.revision, at: 300 };
}

test('only a waived consumer effect may leave its one apply applying beside a live one', () => {
  const waiver = { userId: 'gm-1', at: 150, reason: 'Paid by hand' };
  const recordOf = (kind, phases) => {
    const record = accepted({ effects: ['left', 'live'], kind });
    const left = evidenceOf(phases);
    left.subwrites[0].subwriteId = 'apply';
    Object.assign(record, { revision: 2, updatedAt: 150, state: 'pending' });
    record.audit = [waiveEntry(['left'], 2)];
    record.effectStates = [
      { effectId: 'left', phase: 'waived', evidence: left, waiver },
      { effectId: 'live', phase: 'applying', evidence: evidenceOf(['applying']), waiver: null },
    ];
    return record;
  };
  observeCompanionOperationRecord(recordOf('consumerEffect', ['applying']));
  invalidRecord(recordOf('componentAward', ['applying']));
  invalidRecord(recordOf('consumerEffect', ['applying', 'applying']));
});
