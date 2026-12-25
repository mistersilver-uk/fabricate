import assert from 'node:assert/strict';
import test from 'node:test';

import { createConsumerEffectRegistry } from '../src/systems/companionConsumerEffects.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import {
  COMPANION_COMMAND_AUDIT_MAX,
  COMPANION_PLAN_WRITES_MAX,
  COMPANION_UNSTORABLE_KEY,
  CompanionOperationRecordError,
  archiveCompanionOperationRecord,
  createCompanionOperationRecord,
  companionStorableRefusal,
  observeCompanionOperationRecord,
  sameCompanionOperationPlan,
} from '../src/systems/companionOperationRecord.js';

import { effectEvidence, waiveEntry } from './helpers/companionEffectEvidence.js';
import { rewardPlan, rewardWorld } from './helpers/companionRewardWorld.js';

const OPERATION_ID = 'AbCdEfGhIjKlMn01';

function submission(overrides = {}) {
  return {
    operationId: OPERATION_ID,
    plan: {
      schemaVersion: 1,
      source: { namespace: 'fabricate-premium', occurrenceId: 'activity-1', kind: 'resolution' },
      decisions: [
        { decisionId: 'check', kind: 'roll', payload: { formula: '1d20', options: { bonus: 2 } } },
      ],
      effects: [
        {
          effectId: 'reward',
          kind: 'awardComponents',
          payload: { quantities: [1, 2], componentId: 'iron' },
          requiresDecisionIds: ['check'],
        },
      ],
      ...overrides,
    },
  };
}

function acceptedRecord() {
  return createCompanionOperationRecord(submission(), 100);
}

function activeRecord(state = 'pending') {
  const record = acceptedRecord();
  record.state = state;
  record.revision = 1;
  record.updatedAt = 90;
  record.decisionStates[0] = {
    decisionId: 'check',
    state: 'resolved',
    value: 0,
    evidence: { rollId: 'roll-1' },
  };
  record.effectStates[0] = {
    effectId: 'reward',
    phase: 'applying',
    evidence: effectEvidence('applying'),
    waiver: null,
  };
  return record;
}

function terminalRecord(state = 'completed') {
  const record = activeRecord(state);
  record.effectStates[0] = {
    effectId: 'reward',
    phase: state === 'completed' ? 'applied' : 'waived',
    evidence: state === 'completed' ? effectEvidence('applied') : null,
    waiver:
      state === 'completed'
        ? null
        : { userId: 'gm-1', at: 80, reason: 'Reward repaired outside Fabricate' },
  };
  record.outcome = { awarded: state === 'completed' ? 1 : 0 };
  record.audit = state === 'completed' ? [] : [waiveEntry(['reward'], 1)];
  return record;
}

function precedenceRecord(state) {
  const record = createCompanionOperationRecord(
    submission({
      effects: [
        { effectId: 'review', kind: 'reviewable', payload: null, requiresDecisionIds: [] },
        { effectId: 'failure', kind: 'fallible', payload: null, requiresDecisionIds: [] },
        {
          effectId: 'dependent',
          kind: 'decisionBound',
          payload: null,
          requiresDecisionIds: ['check'],
        },
      ],
    }),
    100
  );
  record.state = state;
  record.revision = 1;
  record.updatedAt = 90;
  return record;
}

function reviewPrecedenceRecord() {
  const record = precedenceRecord('reviewRequired');
  record.effectStates[0] = {
    effectId: 'review',
    phase: 'reviewRequired',
    evidence: effectEvidence('reviewRequired'),
    waiver: null,
  };
  record.effectStates[1] = {
    effectId: 'failure',
    phase: 'knownFailure',
    evidence: effectEvidence('knownFailure'),
    waiver: null,
  };
  return record;
}

function failurePrecedenceRecord() {
  const record = precedenceRecord('failed');
  record.effectStates[1] = {
    effectId: 'failure',
    phase: 'knownFailure',
    evidence: effectEvidence('knownFailure'),
    waiver: null,
  };
  return record;
}

function applyingPrecedenceRecord() {
  const record = precedenceRecord('pending');
  record.effectStates[0] = {
    effectId: 'review',
    phase: 'applying',
    evidence: effectEvidence('applying'),
    waiver: null,
  };
  return record;
}

function expectInvalid(value, code = 'INVALID_COMPANION_OPERATION_RECORD') {
  assert.throws(
    () => observeCompanionOperationRecord(value),
    (error) => error instanceof CompanionOperationRecordError && error.code === code
  );
}

test('creates the exact initial record and canonicalizes object keys without mutating input', () => {
  const input = submission();
  const original = structuredClone(input);
  const record = createCompanionOperationRecord(input, 100);

  assert.deepEqual(input, original);
  assert.deepEqual(record, {
    recordVersion: 1,
    operationId: OPERATION_ID,
    plan: {
      decisions: [
        {
          decisionId: 'check',
          kind: 'roll',
          payload: { formula: '1d20', options: { bonus: 2 } },
        },
      ],
      effects: [
        {
          effectId: 'reward',
          kind: 'awardComponents',
          payload: { componentId: 'iron', quantities: [1, 2] },
          requiresDecisionIds: ['check'],
        },
      ],
      schemaVersion: 1,
      source: { kind: 'resolution', namespace: 'fabricate-premium', occurrenceId: 'activity-1' },
    },
    state: 'accepted',
    revision: 0,
    decisionStates: [{ decisionId: 'check', state: 'pending', value: null, evidence: null }],
    effectStates: [{ effectId: 'reward', phase: 'pending', evidence: null, waiver: null }],
    outcome: null,
    audit: [],
    acceptedAt: 100,
    updatedAt: 100,
    archive: { hiddenAt: null, hiddenBy: null },
  });
});

test('canonical comparison ignores object insertion order and retains array order', () => {
  const left = submission().plan;
  const right = submission({
    source: { kind: 'resolution', occurrenceId: 'activity-1', namespace: 'fabricate-premium' },
    decisions: [
      { payload: { options: { bonus: 2 }, formula: '1d20' }, kind: 'roll', decisionId: 'check' },
    ],
    effects: [
      {
        requiresDecisionIds: ['check'],
        payload: { componentId: 'iron', quantities: [1, 2] },
        kind: 'awardComponents',
        effectId: 'reward',
      },
    ],
  }).plan;

  assert.equal(sameCompanionOperationPlan(left, right), true);
  right.effects[0].payload.quantities.reverse();
  assert.equal(sameCompanionOperationPlan(left, right), false);
});

test('strict plan validation rejects unsupported values without invoking accessors', () => {
  let getterCalls = 0;
  const getterPayload = {};
  Object.defineProperty(getterPayload, 'secret', {
    enumerable: true,
    get() {
      getterCalls += 1;
      return 'no';
    },
  });
  const sparse = [];
  sparse[1] = 'gap';
  class CustomPayload {
    constructor() {
      this.value = 1;
    }
  }
  const cycle = {};
  cycle.self = cycle;
  const symbolPayload = { value: 1 };
  symbolPayload[Symbol('hidden')] = 2;
  const nonEnumerable = {};
  Object.defineProperty(nonEnumerable, 'hidden', { value: 1 });
  const dangerous = JSON.parse('{"__proto__":{"polluted":true}}');

  const invalidInputs = [
    { ...submission(), operationId: 'short' },
    { ...submission(), operationId: 'AbCdEfGhIjKlMn!1' },
    { ...submission(), extra: true },
    submission({ schemaVersion: 2 }),
    submission({ source: { namespace: ' ', occurrenceId: 'x', kind: 'y' } }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: undefined }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: Number.NaN }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: 1n }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: sparse }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: new CustomPayload() }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: cycle }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: getterPayload }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: symbolPayload }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: nonEnumerable }] }),
    submission({ decisions: [{ decisionId: 'x', kind: 'k', payload: dangerous }] }),
    submission({
      decisions: [
        { decisionId: 'same', kind: 'k', payload: null },
        { decisionId: 'same', kind: 'k', payload: null },
      ],
    }),
    submission({
      effects: [{ effectId: 'e', kind: 'k', payload: null, requiresDecisionIds: ['not-declared'] }],
    }),
  ];

  for (const input of invalidInputs) {
    assert.throws(
      () => createCompanionOperationRecord(input, 100),
      (error) =>
        error instanceof CompanionOperationRecordError &&
        error.code === 'INVALID_COMPANION_OPERATION_SUBMISSION'
    );
  }
  assert.equal(getterCalls, 0);
  assert.equal(Object.prototype.polluted, undefined);
});

test('shared acyclic payload references are valid and detached', () => {
  const shared = { nested: { value: false } };
  const input = submission({
    decisions: [{ decisionId: 'a', kind: 'k', payload: shared }],
    effects: [{ effectId: 'e', kind: 'k', payload: shared, requiresDecisionIds: ['a'] }],
  });
  const record = createCompanionOperationRecord(input, 1);
  shared.nested.value = true;
  assert.equal(record.plan.decisions[0].payload.nested.value, false);
  assert.equal(record.plan.effects[0].payload.nested.value, false);
});

const UNSTORABLE_KEYS = ['Actor.x', '-=x', '==x', ''];

/** Plans holding `key` deep in a decision payload, and at the top of an effect payload. */
function unstorablePlans(key) {
  const deep = { rows: [{ nested: { [key]: 1 } }] };
  return [
    submission({ decisions: [{ decisionId: 'check', kind: 'roll', payload: deep }] }),
    submission({
      effects: [{ effectId: 'e', kind: 'k', payload: { [key]: 1 }, requiresDecisionIds: [] }],
    }),
  ];
}

/** A plan whose one effect payload nests `levels` levels of arrays and objects. */
function nestedPlan(levels) {
  let payload = { leaf: 1 };
  for (let level = 2; level < levels; level += 1) payload = level % 2 ? [payload] : { payload };
  return submission({
    effects: [{ effectId: 'e', kind: 'k', payload: { payload }, requiresDecisionIds: [] }],
  });
}

test('acceptance refuses a payload Foundry could not store, before anything else', () => {
  const refuses = (input, reason, label) => {
    assert.throws(
      () => createCompanionOperationRecord(input, 100),
      (error) => error.code === COMPANION_UNSTORABLE_KEY,
      label
    );
    assert.equal(companionStorableRefusal(input.plan), reason, label);
  };
  for (const key of UNSTORABLE_KEYS) {
    for (const input of unstorablePlans(key)) refuses(input, 'unstorable-key', key);
  }
  refuses(nestedPlan(17), 'payload-too-deep', 'one level past the limit');
  refuses(nestedPlan(5000), 'payload-too-deep', 'far past the stack');
  assert.equal(companionStorableRefusal(nestedPlan(16).plan), null);
  assert.ok(createCompanionOperationRecord(nestedPlan(16), 100));
  const storable = submission({
    decisions: [{ decisionId: 'x', kind: 'k', payload: { 'a-=': 1, rows: [[1]] } }],
  });
  assert.equal(companionStorableRefusal(storable.plan), null);
  assert.equal(companionStorableRefusal(submission({ schemaVersion: 2 }).plan), null);
});

test('a record stored before the key rule still reads, holding its key', () => {
  const record = acceptedRecord();
  record.plan.effects[0].payload['Actor.x'] = 1;
  assert.equal(observeCompanionOperationRecord(record).plan.effects[0].payload['Actor.x'], 1);
});

test('a submission Foundry could not store is refused before the claim, writing no page', async () => {
  const world = rewardWorld();
  const { companion } = world.realm('gm');
  for (const key of UNSTORABLE_KEYS) {
    for (const input of unstorablePlans(key)) {
      const answer = await companion.submit(input);
      assert.deepEqual([answer.status, answer.reason], ['invalidInput', 'unstorable-key'], key);
    }
  }
  for (const levels of [17, 5000]) {
    const answer = await companion.submit(nestedPlan(levels));
    assert.deepEqual([answer.status, answer.reason], ['invalidInput', 'payload-too-deep']);
  }
  assert.deepEqual([world.pages.size, Object.keys(world.ledger.state.requests)], [0, []]);
});

test('observes every state at its valid invariant boundary, including clock reversal', () => {
  const awaiting = activeRecord('awaitingDecision');
  awaiting.decisionStates[0] = {
    decisionId: 'check',
    state: 'pending',
    value: null,
    evidence: null,
  };
  awaiting.effectStates[0] = {
    effectId: 'reward',
    phase: 'pending',
    evidence: null,
    waiver: null,
  };

  const review = activeRecord('reviewRequired');
  review.effectStates[0].phase = 'reviewRequired';
  review.effectStates[0].evidence = effectEvidence('reviewRequired');
  const failed = activeRecord('failed');
  failed.effectStates[0].phase = 'knownFailure';
  failed.effectStates[0].evidence = effectEvidence('knownFailure');

  for (const record of [
    acceptedRecord(),
    activeRecord('pending'),
    awaiting,
    review,
    failed,
    reviewPrecedenceRecord(),
    failurePrecedenceRecord(),
    applyingPrecedenceRecord(),
    terminalRecord('completed'),
    terminalRecord('completedWithOmissions'),
  ]) {
    assert.deepEqual(observeCompanionOperationRecord(record), record);
  }
});

test('record validation fails closed for each state, slot, revision and archive contradiction', () => {
  const contradictions = [];
  const add = (record, mutate) => {
    const candidate = structuredClone(record);
    mutate(candidate);
    contradictions.push(candidate);
  };

  add(acceptedRecord(), (record) => {
    record.extra = true;
  });
  add(acceptedRecord(), (record) => {
    record.recordVersion = 2;
  });
  add(acceptedRecord(), (record) => {
    record.revision = 1;
  });
  add(acceptedRecord(), (record) => {
    record.updatedAt += 1;
  });
  add(activeRecord(), (record) => {
    record.revision = 0;
  });
  add(activeRecord(), (record) => {
    record.revision = -1;
  });
  add(activeRecord(), (record) => {
    record.revision = 1.5;
  });
  add(activeRecord(), (record) => {
    record.outcome = false;
  });
  add(activeRecord(), (record) => {
    record.decisionStates[0] = {
      decisionId: 'check',
      state: 'pending',
      value: 0,
      evidence: null,
    };
  });
  add(activeRecord(), (record) => {
    record.decisionStates[0] = {
      decisionId: 'check',
      state: 'pending',
      value: null,
      evidence: null,
    };
    record.effectStates[0].phase = 'applied';
  });
  add(activeRecord(), (record) => {
    record.decisionStates[0].evidence = null;
  });
  add(activeRecord(), (record) => {
    record.effectStates[0] = {
      effectId: 'reward',
      phase: 'pending',
      evidence: { impossible: true },
      waiver: null,
    };
  });
  add(activeRecord(), (record) => {
    record.effectStates[0] = {
      effectId: 'reward',
      phase: 'applied',
      evidence: null,
      waiver: null,
    };
  });
  add(activeRecord(), (record) => {
    record.effectStates[0].waiver = { userId: 'gm', at: 1, reason: 'wrong phase' };
  });
  add(activeRecord(), (record) => {
    record.decisionStates[0] = {
      decisionId: 'check',
      state: 'pending',
      value: null,
      evidence: null,
    };
  });
  add(activeRecord('reviewRequired'), (record) => {
    record.effectStates[0].phase = 'applying';
  });
  add(activeRecord('failed'), (record) => {
    record.effectStates[0].phase = 'reviewRequired';
  });
  add(reviewPrecedenceRecord(), (record) => {
    record.state = 'failed';
  });
  add(failurePrecedenceRecord(), (record) => {
    record.state = 'awaitingDecision';
  });
  add(applyingPrecedenceRecord(), (record) => {
    record.state = 'awaitingDecision';
  });
  add(terminalRecord(), (record) => {
    record.outcome = null;
  });
  add(terminalRecord(), (record) => {
    record.effectStates[0].phase = 'pending';
    record.effectStates[0].evidence = null;
  });
  add(terminalRecord(), (record) => {
    record.decisionStates[0] = {
      decisionId: 'check',
      state: 'pending',
      value: null,
      evidence: null,
    };
  });
  add(terminalRecord(), (record) => {
    record.state = 'completedWithOmissions';
  });
  add(terminalRecord('completedWithOmissions'), (record) => {
    record.effectStates[0].waiver.reason = ' ';
  });
  add(activeRecord(), (record) => {
    record.archive.hiddenAt = 1;
  });
  add(activeRecord(), (record) => {
    record.archive = { hiddenAt: 1, hiddenBy: 'gm' };
  });
  add(activeRecord(), (record) => {
    record.decisionStates = [];
  });
  add(activeRecord(), (record) => {
    record.effectStates[0].effectId = 'different';
  });

  for (const record of contradictions) expectInvalid(record);
});

test('archive is terminal-only, writes visibility once and returns detached idempotent snapshots', () => {
  assert.throws(
    () => archiveCompanionOperationRecord(activeRecord(), { hiddenBy: 'gm-1', hiddenAt: 110 }),
    { code: 'COMPANION_OPERATION_NOT_TERMINAL' }
  );

  const terminal = terminalRecord();
  const archived = archiveCompanionOperationRecord(terminal, { hiddenBy: 'gm-1', hiddenAt: 90 });
  assert.equal(archived.revision, 2);
  assert.equal(archived.updatedAt, 90);
  assert.deepEqual(archived.archive, { hiddenAt: 90, hiddenBy: 'gm-1' });
  assert.deepEqual(terminal.archive, { hiddenAt: null, hiddenBy: null });

  const repeated = archiveCompanionOperationRecord(archived, {
    hiddenBy: 'different-gm',
    hiddenAt: 999,
  });
  assert.deepEqual(repeated, archived);
  repeated.outcome.awarded = 99;
  assert.equal(archived.outcome.awarded, 1);
});

const STAMP = Object.freeze({ userId: 'gm-1', at: 85, reason: 'Checked the hero sheet' });

/** One audit entry with every key, `null` where its command takes none. */
function auditEntry(command, revision, overrides = {}) {
  return {
    commandId: `Cmd${String(revision).padStart(13, '0')}`,
    requestId: `request-${revision}`,
    command,
    userId: 'gm-1',
    at: 85,
    revision,
    effectIds: ['reward'],
    subwriteId: command === 'attest' ? 'r0.a0' : null,
    attested: command === 'attest' ? 'applied' : null,
    reason: null,
    discarded:
      command === 'retry'
        ? [
            {
              effectId: 'reward',
              subwriteId: 'r0.a0',
              reason: 'attestedNotApplied',
              attestation: STAMP,
            },
          ]
        : null,
    ...overrides,
  };
}

function auditedRecord(entries, revision = 40) {
  const record = activeRecord();
  record.revision = revision;
  record.audit = entries;
  return record;
}

test('a valid audit observes as stored, and an accepted record carries an empty one', () => {
  const entries = [
    auditEntry('attest', 2, { attested: 'notApplied' }),
    auditEntry('retry', 3),
    auditEntry('attest', 5, { reason: STAMP.reason }),
    auditEntry('retry', 6, {
      discarded: [{ effectId: 'reward', subwriteId: null, reason: null, attestation: null }],
    }),
  ];
  const record = auditedRecord(entries);
  assert.deepEqual(observeCompanionOperationRecord(record), record);
  const waived = terminalRecord('completedWithOmissions');
  waived.revision = 4;
  waived.audit = [auditEntry('waive', 4, { reason: null })];
  assert.deepEqual(observeCompanionOperationRecord(waived), waived);

  const capped = Array.from({ length: COMPANION_COMMAND_AUDIT_MAX }, (_, index) =>
    auditEntry('attest', index + 1)
  );
  assert.equal(observeCompanionOperationRecord(auditedRecord(capped)).audit.length, capped.length);
});

test('a record without audit, or with an audit that breaks its shape or bounds, reads invalid', () => {
  const contradictions = [];
  const add = (record, mutate) => {
    const candidate = structuredClone(record);
    mutate(candidate);
    contradictions.push(candidate);
  };
  const valid = auditedRecord([auditEntry('retry', 2), auditEntry('attest', 3)]);
  assert.doesNotThrow(() => observeCompanionOperationRecord(valid));

  add(acceptedRecord(), (record) => delete record.audit);
  add(activeRecord(), (record) => delete record.audit);
  add(acceptedRecord(), (record) => {
    record.audit = [auditEntry('waive', 1)];
  });
  add(valid, (record) => {
    record.audit = {};
  });
  for (const key of ['commandId', 'requestId', 'reason', 'discarded']) {
    add(valid, (record) => delete record.audit[0][key]);
  }
  for (const key of ['-=reason', '==reason', 'extra']) {
    add(valid, (record) => {
      record.audit[0][key] = null;
    });
  }
  add(valid, (record) => {
    record.audit[0].discarded[0]['-=attestation'] = null;
  });
  const cleared = { effectId: 'reward', subwriteId: 'r0.a0' };
  const entryBreaks = [
    [1, { commandId: auditEntry('retry', 2).commandId }],
    [0, { commandId: 'too-short' }],
    [0, { command: 'abandon' }],
    [0, { effectIds: ['missing'] }],
    [0, { effectIds: [] }],
    [1, { subwriteId: null }],
    [1, { attested: 'maybe' }],
    [0, { attested: 'applied' }],
    [0, { reason: STAMP.reason }],
    [1, { reason: ' ' }],
    [0, { discarded: [] }],
    [1, { discarded: [] }],
    [0, { discarded: [{ effectId: 'other', subwriteId: null, reason: null, attestation: null }] }],
    [0, { discarded: [{ effectId: 'reward', subwriteId: null, reason: null, attestation: {} }] }],
    [1, { revision: 2 }],
    [1, { revision: valid.revision + 1 }],
    [0, { at: Infinity }],
    [0, { discarded: [{ ...cleared, reason: 'other', attestation: STAMP }] }],
    [0, { discarded: [{ ...cleared, reason: 'attestedNotApplied', attestation: null }] }],
    [1, { attested: 'notApplied', reason: STAMP.reason }],
  ];
  for (const [index, patch] of entryBreaks) {
    add(valid, (record) => Object.assign(record.audit[index], patch));
  }
  add(valid, (record) => {
    record.audit = [auditEntry('waive', 2), auditEntry('waive', 3)];
  });
  add(valid, (record) => {
    record.audit.push(waiveEntry(['reward'], 4));
  });
  add(terminalRecord('completedWithOmissions'), (record) => {
    record.audit = [];
  });
  add(terminalRecord('completedWithOmissions'), (record) => {
    record.audit[0].effectIds = ['reward', 'reward'];
  });
  add(valid, (record) => {
    record.audit = Array.from({ length: COMPANION_COMMAND_AUDIT_MAX + 1 }, (_, index) =>
      auditEntry('retry', index + 1)
    );
  });

  for (const record of contradictions) expectInvalid(record);
});

test('a stored record over the plan caps still observes and runs: they bind acceptance only', async () => {
  const world = rewardWorld();
  const triple = { module: 'm', handler: 'h', version: 1 };
  const registry = createConsumerEffectRegistry();
  const applied = async () => ({ status: 'applied', receipt: {} });
  registry.add({ ...triple, validate: () => true, apply: applied, probe: applied });
  const effectIds = Array.from(
    { length: COMPANION_PLAN_WRITES_MAX + 1 },
    (_, index) => `e${index}`
  );
  const effects = effectIds.map((effectId) => [
    effectId,
    'consumerEffect',
    { ...triple, data: {} },
  ]);
  const one = createCompanionOperationRecord(
    { operationId: OPERATION_ID, plan: rewardPlan(effects.slice(0, 1)) },
    1
  );
  const record = {
    ...one,
    plan: rewardPlan(effects),
    effectStates: effectIds.map((effectId) => ({ ...one.effectStates[0], effectId })),
  };
  assert.throws(() =>
    createCompanionOperationRecord({ operationId: OPERATION_ID, plan: record.plan }, 1)
  );
  const flags = { fabricate: { companionOperationRecord: record } };
  world.pages.set(OPERATION_ID, { id: OPERATION_ID, _id: OPERATION_ID, flags });
  const stored = await world.store().read(OPERATION_ID);
  const executor = createCompanionOperationEffectExecutor({
    consumerHandlers: registry,
    clock: world.clock,
  });
  await executor({ record: stored.record, heldClaim: world.heldClaim(() => true) });
  assert.equal(world.record().state, 'completed');
});
