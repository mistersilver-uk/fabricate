/**
 * The operation members' contract leaf: their rows, outcomes and features, the one message table
 * they share, the answer shape, and the map every internal reason code must reach.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  COMPANION_CONTRACT,
  COMPANION_MEMBERS,
  COMPANION_OUTCOMES,
} from '../src/systems/companionContract.js';
import { createCompanionEffectKinds } from '../src/systems/companionEffectKinds.js';
import {
  COMPANION_OPERATION_INTERNAL_REASONS,
  COMPANION_OPERATION_MESSAGE_KEYS,
  COMPANION_OPERATION_OUTCOME_CLASSES,
  COMPANION_OPERATION_OUTCOMES,
  COMPANION_OPERATION_REASONS,
  COMPANION_OPERATION_RELEASE_REASONS,
  companionOperationAnswer,
  companionOperationResult,
  companionReleaseReason,
} from '../src/systems/companionOperationContract.js';
import { createCompanionOperationRecord } from '../src/systems/companionOperationRecord.js';

import { assertContractResult, localizedString } from './helpers/companionContractOutcomes.js';
import { rewardPlan } from './helpers/companionRewardWorld.js';
import { calledName, walkWithAncestors } from './helpers/moduleAst.js';
import { moduleAstOf } from './helpers/parsedSource.js';

const OPERATION_ID = 'ContractOp000001';
const byText = (left, right) => left.localeCompare(right);
const MEMBERS = [
  'submitCompanionOperation',
  'readCompanionOperation',
  'retryCompanionOperation',
  'attestCompanionOperation',
  'waiveCompanionOperation',
];
const ADDED = [
  'operationAccepted',
  'operationDuplicate',
  'operationConflict',
  'operationNotFound',
  'operationInvalidStored',
  'commandRecorded',
  'commandDuplicate',
  'commandRefused',
  'invalidOperation',
  'operationUnavailable',
  'outcomeUnknown',
];
const SUCCESSES = [
  'operationAccepted',
  'operationDuplicate',
  'read',
  'commandRecorded',
  'commandDuplicate',
];

test('the five members and the registration follow the time member, as stable methods', () => {
  const names = COMPANION_MEMBERS.map((member) => member.name);
  const after = names.indexOf('advanceCraftingRunTime') + 1;
  assert.deepEqual(names.slice(after), [...MEMBERS, 'registerConsumerEffectHandler']);
  for (const member of COMPANION_MEMBERS.slice(after)) {
    assert.deepEqual(
      [member.host, member.path, member.promise, member.kind],
      ['facade', member.name, 'stable', 'method']
    );
  }
  assert.deepEqual(Object.keys(COMPANION_OPERATION_OUTCOMES), ADDED);
  for (const outcome of [...ADDED, 'read', 'staleRevision', 'gmOnly', 'notReady']) {
    assert.equal(COMPANION_OUTCOMES[outcome], outcome, `${outcome} is a declared outcome`);
  }
});

test('features.operations names what a plan and a command may use, frozen', () => {
  const { operations } = COMPANION_CONTRACT.features;
  assert.deepEqual(Object.keys(operations), [
    'planSchemaVersions',
    'effectKinds',
    'commands',
    'attestations',
    'states',
    'phases',
    'decisions',
    'limits',
  ]);
  assert.deepEqual(operations.planSchemaVersions, [1]);
  assert.deepEqual(operations.limits, {
    planWrites: 256,
    planCharacters: 131_072,
    consumerData: 16_384,
  });
  const registered = Object.keys(createCompanionEffectKinds());
  assert.deepEqual(
    [...operations.effectKinds].sort(byText),
    registered.sort(byText),
    'the advertised kinds are exactly the kinds the executor registers'
  );
  assert.deepEqual(operations.commands, ['retry', 'attest', 'waive']);
  assert.deepEqual(operations.attestations, ['applied', 'notApplied']);
  assert.ok(operations.states.includes('completedWithOmissions'));
  assert.ok(operations.phases.effect.includes('waived'));
  assert.ok(operations.phases.subwrite.includes('uncertain'));
  assert.equal(operations.decisions, false);
  assert.ok(Object.isFrozen(operations) && Object.isFrozen(operations.phases));
  assert.ok(Object.isFrozen(operations.phases.effect) && Object.isFrozen(operations.effectKinds));
});

test('one table answers every outcome the members can answer, each a plain string', () => {
  assert.deepEqual(
    Object.keys(COMPANION_OPERATION_MESSAGE_KEYS).sort(byText),
    [...ADDED, 'read', 'staleRevision', 'gmOnly', 'notReady'].sort(byText)
  );
  for (const outcome of Object.keys(COMPANION_OPERATION_MESSAGE_KEYS)) {
    const result = companionOperationResult(outcome, { operationId: OPERATION_ID });
    assert.equal(result.success, SUCCESSES.includes(outcome), `${outcome}'s success`);
    assert.doesNotMatch(localizedString(result.message), /\{/, `${outcome} interpolates nothing`);
  }
});

test('each outcome answers its own message key, and is either definitive or unknown', () => {
  const keys = Object.values(COMPANION_OPERATION_MESSAGE_KEYS);
  assert.equal(new Set(keys).size, keys.length, 'no two outcomes share a message');
  const prefix = 'FABRICATE.Companion.Operation.';
  const conflict = companionOperationAnswer({ status: 'conflict', operationId: 'x' });
  assert.equal(conflict.message, `${prefix}Conflict`);
  const unknown = companionOperationAnswer({ status: 'pending', indeterminate: true });
  assert.equal(unknown.message, `${prefix}Unknown`);
  const { definitive, unknown: resend } = COMPANION_OPERATION_OUTCOME_CLASSES;
  assert.deepEqual(
    [...definitive, ...resend].sort(byText),
    Object.keys(COMPANION_OPERATION_MESSAGE_KEYS).sort(byText),
    'every outcome is classed exactly once'
  );
  assert.deepEqual([...resend].sort(byText), [
    'operationNotFound',
    'operationUnavailable',
    'outcomeUnknown',
  ]);
});

test('a refused release reaches the view as one of its own public reasons', () => {
  const raw = [
    ['active-gm-required', 'active-gm-required'],
    ['ledger-ambiguous', 'ledger-unavailable'],
    ['claim-held', 'claim-held'],
    ['reconstruction-failed', 'recovery-pending'],
    ['claim-mismatch', 'authority-unavailable'],
    ['authority-failed', 'authority-unavailable'],
    ['terminal', 'authority-unavailable'],
    [null, 'authority-unavailable'],
  ];
  for (const [code, reason] of raw) {
    assert.equal(companionReleaseReason(code), reason, String(code));
    assert.ok(COMPANION_OPERATION_RELEASE_REASONS.includes(reason));
  }
});

test('an answer carries every key, frozen, and an undeclared outcome never succeeds', () => {
  assertContractResult(companionOperationResult('operationNotFound', { operationId: 'x' }), {
    success: false,
    outcome: 'operationNotFound',
    message: COMPANION_OPERATION_MESSAGE_KEYS.operationNotFound,
    messageData: null,
    operationId: 'x',
    reason: null,
    operation: null,
  });
  const later = companionOperationResult('someOutcomeFromALaterVersion');
  assert.equal(later.success, false);
  assert.equal(later.message, COMPANION_OPERATION_MESSAGE_KEYS.operationUnavailable);
});

const record = () =>
  createCompanionOperationRecord(
    { operationId: OPERATION_ID, plan: rewardPlan([['grant', 'recipeKnowledgeGrant', {}]]) },
    10
  );

/** `[internal answer, outcome, reason, carries a view]`. */
const ANSWERS = [
  [{ status: 'accepted', record: record() }, 'operationAccepted', null, true],
  [
    { status: 'accepted', record: record(), reason: 'executor-failed', recoveryRequired: true },
    'operationAccepted',
    'recovery-required',
    true,
  ],
  [
    { status: 'accepted', record: record(), reason: 'claim-lost' },
    'operationAccepted',
    'claim-lost',
    true,
  ],
  [{ status: 'duplicate', record: record() }, 'operationDuplicate', null, true],
  [{ status: 'duplicate', record: record(), command: 'retry' }, 'commandDuplicate', null, true],
  [{ status: 'updated', record: record(), command: 'waive' }, 'commandRecorded', null, true],
  [{ status: 'conflict', record: record() }, 'operationConflict', null, true],
  [{ status: 'stale', record: record() }, 'staleRevision', null, true],
  [{ status: 'notFound' }, 'operationNotFound', null, false],
  [{ status: 'invalidStored', record: record() }, 'operationInvalidStored', null, false],
  [{ status: 'invalidInput' }, 'invalidOperation', 'invalid-input', false],
  [
    { status: 'invalidInput', reason: 'unstorable-key' },
    'invalidOperation',
    'unstorable-key',
    false,
  ],
  [{ status: 'refused', reason: 'gm-required' }, 'gmOnly', null, false],
  [
    { status: 'refused', reason: 'reserved-operation-id' },
    'invalidOperation',
    'reserved-operation-id',
    false,
  ],
  [{ status: 'refused', reason: 'terminal', record: record() }, 'commandRefused', 'terminal', true],
  [
    { status: 'refused', reason: 'not-yet-coded' },
    'operationUnavailable',
    'authority-unavailable',
    false,
  ],
  [
    { status: 'pending', indeterminate: true, reason: 'timeout' },
    'outcomeUnknown',
    'timeout',
    false,
  ],
  [{ status: 'unavailable', reason: 'queue-timeout' }, 'operationUnavailable', 'claim-held', false],
  [
    { status: 'unavailable', reason: 'not-yet-coded' },
    'operationUnavailable',
    'authority-unavailable',
    false,
  ],
  [undefined, 'operationUnavailable', 'authority-unavailable', false],
  [{ status: 'invalidInput', reason: 'claim-held' }, 'invalidOperation', 'invalid-input', false],
  [
    { status: 'unavailable', reason: 'terminal' },
    'operationUnavailable',
    'authority-unavailable',
    false,
  ],
  [
    { status: 'unavailable', reason: 'claim-context-unavailable' },
    'operationUnavailable',
    'authority-unavailable',
    false,
  ],
];

test('each internal answer maps to its outcome and public reason', () => {
  for (const [answer, outcome, reason, viewed] of ANSWERS) {
    const result = companionOperationAnswer(answer && { operationId: OPERATION_ID, ...answer });
    const label = `${answer?.status} ${answer?.reason ?? ''}`;
    assert.deepEqual([result.outcome, result.reason], [outcome, reason], label);
    assert.equal(result.operation?.operationId === OPERATION_ID, viewed, `${label} view`);
    assert.ok(Object.isFrozen(result));
  }
  const found = companionOperationAnswer({
    status: 'found',
    operationId: 'x',
    operation: { a: 1 },
  });
  assert.deepEqual([found.outcome, found.success, found.operation], ['read', true, { a: 1 }]);
});

/** Each internal code that is not itself public, to the public reason a member answers. */
const RENAMED = {
  'executor-failed': 'recovery-required',
  'write-unconfirmed': 'recovery-required',
  'queue-timeout': 'claim-held',
  'claim-release-failed': 'claim-held',
  'reconstruction-failed': 'recovery-pending',
  'reconstruction-unavailable': 'recovery-pending',
  'secure-random-unavailable': 'random-id-unavailable',
  'ledger-missing': 'ledger-unavailable',
  'ledger-ambiguous': 'ledger-unavailable',
  'ledger-unsettled': 'ledger-unavailable',
  'ledger-create-denied': 'ledger-unavailable',
  'ledger-create-failed': 'ledger-unavailable',
  'operation-failed': 'authority-unavailable',
  'claim-context-unavailable': 'authority-unavailable',
  'claim-mismatch': 'authority-unavailable',
  'invalid-disposition': 'authority-unavailable',
  'prepare-token-invalid': 'authority-unavailable',
  'request-already-applied': 'authority-unavailable',
  'request-id-collision': 'authority-unavailable',
  'request-not-replayable': 'authority-unavailable',
  'response-not-serializable': 'authority-unavailable',
};

test('each renamed internal code answers its own public reason', () => {
  for (const [code, reason] of Object.entries(RENAMED)) {
    const answer = companionOperationAnswer({ status: 'unavailable', reason: code });
    assert.deepEqual([answer.outcome, answer.reason], ['operationUnavailable', reason], code);
  }
  const renamed = Object.entries(COMPANION_OPERATION_INTERNAL_REASONS).filter(
    ([code, reason]) => reason !== null && code !== reason
  );
  assert.deepEqual(Object.fromEntries(renamed), RENAMED, 'every renamed code is pinned here');
  assert.deepEqual(COMPANION_OPERATION_REASONS.invalidOperation, [
    'unknown-key',
    'decisions-unsupported',
    'unstorable-key',
    'payload-too-deep',
    'data-too-large',
    'reserved-operation-id',
    'invalid-input',
  ]);
});

test('a successful answer names only why its run did not finish', () => {
  const rows = [
    ['accepted', { reason: 'record-unavailable' }, 'operationAccepted', 'record-unavailable'],
    ['duplicate', { reason: 'claim-lost' }, 'operationDuplicate', 'claim-lost'],
    ['updated', { reason: 'claim-lost', command: 'retry' }, 'commandRecorded', 'claim-lost'],
    ['duplicate', { recoveryRequired: true }, 'operationDuplicate', 'recovery-required'],
    ['accepted', { reason: 'terminal' }, 'operationAccepted', null],
  ];
  for (const [status, fields, outcome, reason] of rows) {
    const answer = companionOperationAnswer({ status, record: record(), ...fields });
    assert.deepEqual([answer.outcome, answer.reason], [outcome, reason], status);
  }
});

/** The modules whose answers reach a member, and the calls that build an answer from a code. */
const ANSWERING = [
  'companionOperationAuthority',
  'companionOperationCommands',
  'companionOperationStore',
  'companionOperationDispositions',
  'companionOperationRecovery',
  'journalRunAuthority',
  'journalRunLedger',
  'journalRunSettlement',
];
const BUILDERS = new Set(['unavailable', 'refused']);
const KEBAB = /^[a-z]+(?:-[a-z]+)+$/;

const keyOf = (property) => property.key?.name ?? property.key?.value;
/** An object literal that names a `status` is an answer; a stored failure names none. */
const answers = (object) => object?.properties?.some((entry) => keyOf(entry) === 'status');

/**
 * Every code these modules spell: each kebab-case literal, unless it is an argument of a call that
 * builds no answer or the value of a key other than `reason`, and any literal answer `reason`.
 */
function internalCodes() {
  const codes = new Set();
  for (const name of ANSWERING) {
    const { ast } = moduleAstOf(`src/systems/${name}.js`);
    walkWithAncestors(ast, (node, ancestors) => {
      if (node.type !== 'Literal' || typeof node.value !== 'string') return;
      const parent = ancestors.at(-1);
      const property = parent?.type === 'Property' && parent.value === node;
      const reason = property && keyOf(parent) === 'reason' && answers(ancestors.at(-2));
      const argument = parent?.type === 'CallExpression' && parent.arguments.includes(node);
      if (reason || (argument && BUILDERS.has(calledName(parent)))) codes.add(node.value);
      else if (KEBAB.test(node.value) && !property && !argument) codes.add(node.value);
    });
  }
  return codes;
}

test('every internal reason code maps to an enumerated public reason', () => {
  const codes = internalCodes();
  assert.ok(codes.size > 40, `the sweep reads the codes, got ${codes.size}`);
  assert.ok(codes.has('queue-timeout') && codes.has('timeout'), 'both arms of the sweep read');
  const unmapped = [...codes].filter(
    (code) => !Object.hasOwn(COMPANION_OPERATION_INTERNAL_REASONS, code)
  );
  assert.deepEqual(unmapped, [], 'a new internal code needs its public reason');
  const listed = new Set(Object.values(COMPANION_OPERATION_REASONS).flat());
  for (const [code, reason] of Object.entries(COMPANION_OPERATION_INTERNAL_REASONS)) {
    assert.ok(reason === null || listed.has(reason), `${code} maps to an enumerated reason`);
  }
  for (const reason of listed) assert.equal(COMPANION_OPERATION_INTERNAL_REASONS[reason], reason);
});
