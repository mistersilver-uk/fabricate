/**
 * The outcomes, reasons, member names, features, shared message-key table and answer of the
 * companion operation members. A Foundry-free leaf, so `companionContract.js` can spread its
 * tokens, rows and features into the published contract.
 */
import { COMPANION_SUBWRITE_PHASES } from './companionOperationEvidence.js';
import {
  COMPANION_CONSUMER_DATA_MAX,
  COMPANION_EFFECT_PHASES,
  COMPANION_OPERATION_STATES,
  COMPANION_PLAN_CHARACTERS_MAX,
  COMPANION_PLAN_EFFECTS_MAX,
} from './companionOperationRecord.js';
import { companionOperationView } from './companionOperationView.js';

/** The outcomes the members add; they also answer `read`, `staleRevision`, `gmOnly`, `notReady`. */
export const COMPANION_OPERATION_OUTCOMES = Object.freeze({
  operationAccepted: 'operationAccepted',
  operationDuplicate: 'operationDuplicate',
  operationConflict: 'operationConflict',
  operationNotFound: 'operationNotFound',
  operationInvalidStored: 'operationInvalidStored',
  commandRecorded: 'commandRecorded',
  commandDuplicate: 'commandDuplicate',
  commandRefused: 'commandRefused',
  invalidOperation: 'invalidOperation',
  operationUnavailable: 'operationUnavailable',
  outcomeUnknown: 'outcomeUnknown',
});

const OUTCOMES = Object.freeze({
  ...COMPANION_OPERATION_OUTCOMES,
  read: 'read',
  staleRevision: 'staleRevision',
  gmOnly: 'gmOnly',
  notReady: 'notReady',
});

/** What `registerConsumerEffectHandler` answers; only `registered` succeeds. */
export const COMPANION_REGISTRATION_OUTCOMES = Object.freeze({
  registered: 'registered',
  invalidHandler: 'invalidHandler',
  moduleInactive: 'moduleInactive',
  alreadyRegistered: 'alreadyRegistered',
});

export const COMPANION_REGISTRATION_MESSAGE_KEYS = Object.freeze({
  registered: 'FABRICATE.Companion.Registration.Registered',
  invalidHandler: 'FABRICATE.Companion.Registration.InvalidHandler',
  moduleInactive: 'FABRICATE.Companion.Registration.ModuleInactive',
  alreadyRegistered: 'FABRICATE.Companion.Registration.AlreadyRegistered',
});

/** The operation members, in their published order after `advanceCraftingRunTime`. */
export const COMPANION_OPERATION_MEMBER_NAMES = Object.freeze([
  'submitCompanionOperation',
  'readCompanionOperation',
  'retryCompanionOperation',
  'attestCompanionOperation',
  'waiveCompanionOperation',
]);

/** One table for every operation member: they answer about one shared record. */
export const COMPANION_OPERATION_MESSAGE_KEYS = Object.freeze({
  [OUTCOMES.operationAccepted]: 'FABRICATE.Companion.Operation.Accepted',
  [OUTCOMES.operationDuplicate]: 'FABRICATE.Companion.Operation.Duplicate',
  [OUTCOMES.operationConflict]: 'FABRICATE.Companion.Operation.Conflict',
  [OUTCOMES.operationNotFound]: 'FABRICATE.Companion.Operation.NotFound',
  [OUTCOMES.operationInvalidStored]: 'FABRICATE.Companion.Operation.InvalidStored',
  [OUTCOMES.read]: 'FABRICATE.Companion.Operation.Read',
  [OUTCOMES.commandRecorded]: 'FABRICATE.Companion.Operation.CommandRecorded',
  [OUTCOMES.commandDuplicate]: 'FABRICATE.Companion.Operation.CommandDuplicate',
  [OUTCOMES.commandRefused]: 'FABRICATE.Companion.Operation.CommandRefused',
  [OUTCOMES.staleRevision]: 'FABRICATE.Companion.Operation.StaleRevision',
  [OUTCOMES.invalidOperation]: 'FABRICATE.Companion.Operation.Invalid',
  [OUTCOMES.operationUnavailable]: 'FABRICATE.Companion.Operation.Unavailable',
  [OUTCOMES.outcomeUnknown]: 'FABRICATE.Companion.Operation.Unknown',
  [OUTCOMES.gmOnly]: 'FABRICATE.Companion.Operation.GMOnly',
  [OUTCOMES.notReady]: 'FABRICATE.Companion.Operation.NotReady',
});

const SUCCESSFUL = new Set([
  OUTCOMES.operationAccepted,
  OUTCOMES.operationDuplicate,
  OUTCOMES.read,
  OUTCOMES.commandRecorded,
  OUTCOMES.commandDuplicate,
]);

/**
 * Every `reason` a member answers, by outcome; any other unsuccessful outcome answers `null`, and
 * a successful one `null` or a reason the run did not finish (`UNFINISHED`, `recovery-required`).
 */
export const COMPANION_OPERATION_REASONS = Object.freeze({
  invalidOperation: Object.freeze([
    'unknown-key',
    'decisions-unsupported',
    'unstorable-key',
    'payload-too-deep',
    'data-too-large',
    'reserved-operation-id',
    'invalid-input',
  ]),
  operationUnavailable: Object.freeze([
    'service-unavailable',
    'ledger-unavailable',
    'active-gm-missing',
    'active-gm-required',
    'claim-held',
    'claim-lost',
    'recovery-pending',
    'recovery-required',
    'store-unavailable',
    'record-unavailable',
    'random-id-unavailable',
    'authority-unavailable',
  ]),
  commandRefused: Object.freeze([
    'command-id-conflict',
    'terminal',
    'awaiting-decision',
    'in-flight',
    'audit-full',
    'unknown-effect',
    'unknown-subwrite',
    'not-known-failure',
    'take-not-rolled-back',
    'not-uncertain',
    'replayed-subwrite',
    'proven-applied',
    'probe-unavailable',
    'not-waivable',
    'invalid-transition',
  ]),
  outcomeUnknown: Object.freeze(['timeout']),
});

const PUBLIC = Object.values(COMPANION_OPERATION_REASONS).flat();
const ITSELF = Object.fromEntries(PUBLIC.map((reason) => [reason, reason]));

/**
 * Every internal code the member path answers, to its public reason; `null` is answered by the
 * outcome alone. A code missing here answers `authority-unavailable`.
 */
export const COMPANION_OPERATION_INTERNAL_REASONS = Object.freeze({
  ...ITSELF,
  'gm-required': null,
  // Produced only by a run that failed outside the executor, or a missing claim context.
  'operation-failed': 'authority-unavailable',
  'claim-context-unavailable': 'authority-unavailable',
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
  'claim-mismatch': 'authority-unavailable',
  'invalid-disposition': 'authority-unavailable',
  'prepare-token-invalid': 'authority-unavailable',
  'request-already-applied': 'authority-unavailable',
  'request-id-collision': 'authority-unavailable',
  'request-not-replayable': 'authority-unavailable',
  'response-not-serializable': 'authority-unavailable',
});

/** The public reasons `operation.recovery.refusedRelease` may carry. */
export const COMPANION_OPERATION_RELEASE_REASONS = Object.freeze([
  'active-gm-required',
  'ledger-unavailable',
  'claim-held',
  'recovery-pending',
  'authority-unavailable',
]);

/**
 * Each outcome's class: a definitive one means the record is settled for that request (written,
 * or nothing written); an unknown one may still land, so the caller resends under the same id.
 */
export const COMPANION_OPERATION_OUTCOME_CLASSES = Object.freeze({
  definitive: Object.freeze([
    ...SUCCESSFUL,
    OUTCOMES.operationConflict,
    OUTCOMES.operationInvalidStored,
    OUTCOMES.staleRevision,
    OUTCOMES.commandRefused,
    OUTCOMES.invalidOperation,
    OUTCOMES.gmOnly,
    OUTCOMES.notReady,
  ]),
  unknown: Object.freeze([
    OUTCOMES.operationNotFound,
    OUTCOMES.operationUnavailable,
    OUTCOMES.outcomeUnknown,
  ]),
});

/** The run did not finish although the answer succeeded: a later recovery pass or GM resumes it. */
const UNFINISHED = new Set(['claim-lost', 'record-unavailable']);

/** The effect kinds a plan may name, as the effect executor registers them. */
const EFFECT_KINDS = Object.freeze([
  'componentAward',
  'currencyCredit',
  'pooledHoldingsConsume',
  'recipeKnowledgeGrant',
  'consumerEffect',
]);

/** `features.operations`: what a submitted plan and a command may use. */
export const COMPANION_OPERATION_FEATURES = Object.freeze({
  planSchemaVersions: Object.freeze([1]),
  effectKinds: EFFECT_KINDS,
  commands: Object.freeze(['retry', 'attest', 'waive']),
  attestations: Object.freeze(['applied', 'notApplied']),
  states: COMPANION_OPERATION_STATES,
  phases: Object.freeze({ effect: COMPANION_EFFECT_PHASES, subwrite: COMPANION_SUBWRITE_PHASES }),
  decisions: false,
  limits: Object.freeze({
    planEffects: COMPANION_PLAN_EFFECTS_MAX,
    planCharacters: COMPANION_PLAN_CHARACTERS_MAX,
    consumerData: COMPANION_CONSUMER_DATA_MAX,
  }),
});

/**
 * What `companionContract.js` spreads in: the operation members then the registration member,
 * their outcomes and the `features` entry.
 */
export const COMPANION_OPERATION_CONTRACT = Object.freeze({
  memberNames: Object.freeze([
    ...COMPANION_OPERATION_MEMBER_NAMES,
    'registerConsumerEffectHandler',
  ]),
  outcomes: Object.freeze({ ...COMPANION_OPERATION_OUTCOMES, ...COMPANION_REGISTRATION_OUTCOMES }),
  features: Object.freeze({ operations: COMPANION_OPERATION_FEATURES }),
});

/**
 * Build one answer, `{ success, outcome, message, messageData, operationId, reason, operation }`,
 * every key present. An undeclared outcome answers the unavailable message and never succeeds.
 */
export function companionOperationResult(outcome, fields = {}) {
  const { operationId = null, reason = null, messageData = null, operation = null } = fields;
  return Object.freeze({
    success: SUCCESSFUL.has(outcome),
    outcome,
    message:
      COMPANION_OPERATION_MESSAGE_KEYS[outcome] ??
      COMPANION_OPERATION_MESSAGE_KEYS[OUTCOMES.operationUnavailable],
    messageData,
    operationId,
    reason,
    operation,
  });
}

/** One registration answer, `{ success, outcome, message, messageData }`. */
export function companionRegistrationResult(outcome, messageData = null) {
  const message = COMPANION_REGISTRATION_MESSAGE_KEYS[outcome];
  return Object.freeze({ success: outcome === 'registered', outcome, message, messageData });
}

/** The public reason for an internal code; an unmapped one is `authority-unavailable`. */
function publicReason(code, fallback = 'authority-unavailable') {
  if (typeof code !== 'string') return fallback;
  const known = Object.hasOwn(COMPANION_OPERATION_INTERNAL_REASONS, code);
  return known ? COMPANION_OPERATION_INTERNAL_REASONS[code] : 'authority-unavailable';
}

/** The public reason a refused recovery release carries, from its internal code. */
export function companionReleaseReason(code) {
  const reason = publicReason(code);
  return COMPANION_OPERATION_RELEASE_REASONS.includes(reason) ? reason : 'authority-unavailable';
}

/** The public reason for `code` when `outcome`'s own list holds it, else that list's fallback. */
function listed(code, outcome) {
  const reason = publicReason(code, null);
  if (COMPANION_OPERATION_REASONS[outcome].includes(reason)) return reason;
  return outcome === 'invalidOperation' ? 'invalid-input' : 'authority-unavailable';
}

/** The outcome whose reason list holds `code`, else `undefined`. */
const listing = (code) =>
  Object.keys(COMPANION_OPERATION_REASONS).find((outcome) =>
    COMPANION_OPERATION_REASONS[outcome].includes(code)
  );

function unfinished({ recoveryRequired, reason }) {
  if (recoveryRequired === true) return 'recovery-required';
  return UNFINISHED.has(reason) ? reason : null;
}

/** Each internal status's `[outcome, reason]`; an unlisted one is unavailable. */
const MAPPED = Object.freeze({
  accepted: (answer) => [OUTCOMES.operationAccepted, unfinished(answer)],
  duplicate: (answer) => [
    answer.command ? OUTCOMES.commandDuplicate : OUTCOMES.operationDuplicate,
    unfinished(answer),
  ],
  updated: (answer) => [OUTCOMES.commandRecorded, unfinished(answer)],
  conflict: () => [OUTCOMES.operationConflict, null],
  stale: () => [OUTCOMES.staleRevision, null],
  found: () => [OUTCOMES.read, null],
  notFound: () => [OUTCOMES.operationNotFound, null],
  invalidStored: () => [OUTCOMES.operationInvalidStored, null],
  invalidInput: ({ reason }) => [OUTCOMES.invalidOperation, listed(reason, 'invalidOperation')],
  refused: ({ reason }) => {
    if (reason === 'gm-required') return [OUTCOMES.gmOnly, null];
    const code = publicReason(reason);
    return [listing(code) ?? OUTCOMES.operationUnavailable, code];
  },
  pending: ({ indeterminate }) =>
    indeterminate === true
      ? [OUTCOMES.outcomeUnknown, 'timeout']
      : [OUTCOMES.operationUnavailable, 'authority-unavailable'],
});

function mapped(answer) {
  if (Object.hasOwn(MAPPED, answer.status)) return MAPPED[answer.status](answer);
  return [OUTCOMES.operationUnavailable, listed(answer.reason, 'operationUnavailable')];
}

/**
 * The member answer for one internal answer of the operation authority. `recovery` is the
 * authority's `recoveryStatus()`, for the view of a returned record.
 */
export function companionOperationAnswer(answer, recovery = {}) {
  const [outcome, reason] = mapped(answer ?? {});
  const stored = outcome === OUTCOMES.operationInvalidStored ? null : answer?.record;
  const operation = stored ? companionOperationView(stored, recovery) : (answer?.operation ?? null);
  const operationId = typeof answer?.operationId === 'string' ? answer.operationId : null;
  return companionOperationResult(outcome, { operationId, reason, operation });
}
