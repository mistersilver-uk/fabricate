import { canonicalJson } from '../utils/canonicalJson.js';
import { isPlainObject } from '../utils/scalars.js';

import {
  COMPANION_COMMAND_AUDIT_MAX,
  nextCommandRecord,
} from './companionOperationDispositions.js';
import {
  CompanionOperationRecordError,
  assertCompanionEffectEvidence,
  storableRefusal,
  deriveNonterminalState,
  hasInFlightCompanionEffect,
  hasReplayableCompanionMacro,
  nextCompletedRecord,
  nextEffectTransition,
} from './companionOperationEvidence.js';

export {
  COMPANION_COMMAND_AUDIT_MAX,
  companionCommandRefusal,
} from './companionOperationDispositions.js';
export {
  COMPANION_REPLAY_CLASSES,
  deriveCompanionEffectPhase,
  hasInFlightCompanionEffect,
  hasReplayableCompanionMacro,
  CompanionOperationRecordError,
} from './companionOperationEvidence.js';

const OPERATION_ID_PATTERN = /^[A-Za-z0-9]{16}$/u;

/** The code of a plan refused at acceptance for a payload Foundry could not store as given. */
export const COMPANION_UNSTORABLE_KEY = 'UNSTORABLE_COMPANION_OPERATION_KEY';

/** The effect kind another module owns, and the most characters of canonical JSON its `data` holds. */
export const CONSUMER_EFFECT_KIND = 'consumerEffect';
export const COMPANION_CONSUMER_DATA_MAX = 16_384;

/**
 * The most effects one plan holds. Every transition re-observes the whole record, so a run costs
 * the square of its effects while it holds the shared claim: 64 consumer effects took 0.8 s and
 * 128 took 3.5 s on an idle machine.
 */
export const COMPANION_PLAN_EFFECTS_MAX = 64;
/**
 * The most characters of canonical JSON one plan holds. The plan is relayed in one socket message
 * and copied into every record write with its evidence, so it stays well under a 1 MB message.
 */
export const COMPANION_PLAN_CHARACTERS_MAX = 131_072;

/** The longest transport request or session id a command may carry into the audit. */
export const COMPANION_REQUEST_ID_MAX = 64;
/** The record states and effect phases a stored record may hold, in data-models order. */
export const COMPANION_OPERATION_STATES = Object.freeze([
  'accepted',
  'pending',
  'awaitingDecision',
  'reviewRequired',
  'failed',
  'completed',
  'completedWithOmissions',
]);
export const COMPANION_EFFECT_PHASES = Object.freeze([
  'pending',
  'applying',
  'applied',
  'knownFailure',
  'reviewRequired',
  'waived',
]);
const RECORD_STATES = new Set(COMPANION_OPERATION_STATES);
const DECISION_STATES = new Set(['pending', 'resolved']);
const EFFECT_PHASES = new Set(COMPANION_EFFECT_PHASES);
const TERMINAL_STATES = new Set(['completed', 'completedWithOmissions']);
const EXECUTABLE_STATES = new Set(['accepted', 'pending']);
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const AUDIT_KEYS = [
  'commandId',
  'requestId',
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
const AUDIT_COMMANDS = new Set(['retry', 'attest', 'waive']);
const ATTESTED = new Set(['applied', 'notApplied']);

/** Create the immutable accepted snapshot for one validated operation submission. */
export function createCompanionOperationRecord(submission, acceptedAt) {
  const code = 'INVALID_COMPANION_OPERATION_SUBMISSION';
  const input = structuralObject(submission, ['operationId', 'plan'], 'submission', code);
  const operationId = normalizeOperationId(input.operationId, code);
  const plan = normalizePlan(input.plan, code);
  assertStorablePayloads(plan);
  const timestamp = finiteNumber(acceptedAt, 'acceptedAt', code);
  return {
    recordVersion: 1,
    operationId,
    plan,
    state: 'accepted',
    revision: 0,
    decisionStates: plan.decisions.map(({ decisionId }) => ({
      decisionId,
      state: 'pending',
      value: null,
      evidence: null,
    })),
    effectStates: plan.effects.map(({ effectId }) => ({
      effectId,
      phase: 'pending',
      evidence: null,
      waiver: null,
    })),
    outcome: null,
    audit: [],
    acceptedAt: timestamp,
    updatedAt: timestamp,
    archive: { hiddenAt: null, hiddenBy: null },
  };
}

/** Validate persisted evidence and return a detached, canonical snapshot. */
export function observeCompanionOperationRecord(value) {
  const code = 'INVALID_COMPANION_OPERATION_RECORD';
  const input = structuralObject(
    value,
    [
      'recordVersion',
      'operationId',
      'plan',
      'state',
      'revision',
      'decisionStates',
      'effectStates',
      'outcome',
      'audit',
      'acceptedAt',
      'updatedAt',
      'archive',
    ],
    'record',
    code
  );
  if (input.recordVersion !== 1) invalid('Unknown companion operation record version', code);
  if (!RECORD_STATES.has(input.state)) invalid('Unknown companion operation state', code);

  const plan = normalizePlan(input.plan, code);
  const record = {
    recordVersion: 1,
    operationId: normalizeOperationId(input.operationId, code),
    plan,
    state: input.state,
    revision: revision(input.revision, code),
    decisionStates: normalizeDecisionStates(input.decisionStates, code),
    effectStates: normalizeEffectStates(input.effectStates, code),
    outcome: normalizeJson(input.outcome, code),
    audit: normalizeAudit(input.audit, plan, code),
    acceptedAt: finiteNumber(input.acceptedAt, 'acceptedAt', code),
    updatedAt: finiteNumber(input.updatedAt, 'updatedAt', code),
    archive: normalizeArchive(input.archive, code),
  };
  assertSlotIdentity(record, code);
  assertSlotInvariants(record, code);
  assertAudit(record, code);
  assertRecordState(record, code);
  return record;
}

/**
 * Whether a stored record may reach the executor: an accepted or pending record with no mutation
 * in flight, or a review-required one due a macro replay. Every other state waits for its own
 * explicit ingress, and an in-flight mutation is uncertain evidence a recovery pass settles first.
 */
export function isExecutableCompanionRecord(record) {
  if (record?.state === 'reviewRequired') return hasReplayableCompanionMacro(record);
  if (!EXECUTABLE_STATES.has(record?.state)) return false;
  return !hasInFlightCompanionEffect(record);
}

/**
 * Why Foundry could not store a plan's payloads (`storableRefusal`'s `unstorable-key` or
 * `payload-too-deep`), or `data-too-large` for a plan or consumer `data` over its cap, or `null`, also for a plan that
 * is otherwise invalid. Only acceptance refuses one: reading a stored record never applies it.
 */
export function companionStorableRefusal(plan, otherwise = null) {
  try {
    return payloadRefusal(normalizePlan(plan, 'INVALID_COMPANION_OPERATION_SUBMISSION'));
  } catch (error) {
    return error?.reason ?? otherwise;
  }
}

/** As `companionStorableRefusal`, but a plan that is invalid in any other way is `invalid-input`. */
export const companionPlanRefusal = (plan) => companionStorableRefusal(plan, 'invalid-input');

function payloadRefusal(plan) {
  const { decisions, effects } = plan;
  if (effects.length > COMPANION_PLAN_EFFECTS_MAX) return 'data-too-large';
  if (canonicalJson(plan).length > COMPANION_PLAN_CHARACTERS_MAX) return 'data-too-large';
  for (const { payload } of [...decisions, ...effects]) {
    const refusal = storableRefusal(payload);
    if (refusal) return refusal;
  }
  const large = ({ kind, payload }) =>
    kind === CONSUMER_EFFECT_KIND &&
    isPlainObject(payload) &&
    canonicalJson(payload.data ?? null).length > COMPANION_CONSUMER_DATA_MAX;
  return effects.some(large) ? 'data-too-large' : null;
}

/**
 * `value` as the store keeps it, by the store's own JSON and key rules, or `null`. Its walk stops
 * past `budget` nodes, so shared references cannot make it run long.
 */
export function companionStoredJson(value, budget) {
  try {
    if (storableRefusal(value, budget)) return null;
    return normalizeJson(value, 'INVALID_COMPANION_OPERATION_RECORD');
  } catch {
    return null;
  }
}

function assertStorablePayloads(plan) {
  const refusal = payloadRefusal(plan);
  if (refusal) invalid(`A payload cannot be stored as given: ${refusal}`, COMPANION_UNSTORABLE_KEY);
}

/** Whether two valid plans differ only in object key insertion order. */
export function sameCompanionOperationPlan(left, right) {
  const code = 'INVALID_COMPANION_OPERATION_SUBMISSION';
  return JSON.stringify(normalizePlan(left, code)) === JSON.stringify(normalizePlan(right, code));
}

/** Validate and return one unmodified Foundry operation id. */
export function observeCompanionOperationId(value) {
  return normalizeOperationId(value, 'INVALID_COMPANION_OPERATION_ID');
}

/** Return the first terminal archive transition, or an unchanged detached snapshot on repetition. */
export function archiveCompanionOperationRecord(record, { hiddenBy, hiddenAt } = {}) {
  const current = observeCompanionOperationRecord(record);
  if (!TERMINAL_STATES.has(current.state)) {
    invalid(
      'Only a terminal companion operation may be archived',
      'COMPANION_OPERATION_NOT_TERMINAL'
    );
  }
  if (current.archive.hiddenAt !== null) return current;
  const code = 'INVALID_COMPANION_OPERATION_ARCHIVE';
  if (current.revision === Number.MAX_SAFE_INTEGER) {
    invalid('Companion operation revision cannot advance', code);
  }
  const next = {
    ...current,
    revision: current.revision + 1,
    updatedAt: finiteNumber(hiddenAt, 'hiddenAt', code),
    archive: {
      hiddenAt: finiteNumber(hiddenAt, 'hiddenAt', code),
      hiddenBy: nonblankString(hiddenBy, 'hiddenBy', code),
    },
  };
  return observeCompanionOperationRecord(next);
}

/**
 * Apply one effect change as the next revision; throws `COMPANION_OPERATION_STALE_REVISION` or
 * `INVALID_COMPANION_EFFECT_TRANSITION`. Input: `{ effectId, subwriteId, expectedRevision, at, change }`.
 */
export function transitionCompanionOperationEffect(record, input) {
  return observeTransition(nextEffectTransition(observeCompanionOperationRecord(record), input));
}

/** Complete a record whose every effect is applied or waived, deriving its outcome from evidence. */
export function completeCompanionOperationRecord(record, input) {
  return observeTransition(nextCompletedRecord(observeCompanionOperationRecord(record), input));
}

/** Apply one admitted GM command as the next revision; a refused one throws, as a transition does. */
export function commandCompanionOperationRecord(record, input) {
  return observeTransition(nextCommandRecord(observeCompanionOperationRecord(record), input));
}

function observeTransition(next) {
  try {
    return observeCompanionOperationRecord(next);
  } catch (error) {
    if (!(error instanceof CompanionOperationRecordError)) throw error;
    return invalid(error.message, 'INVALID_COMPANION_EFFECT_TRANSITION');
  }
}

function normalizePlan(value, code) {
  const plan = structuralObject(
    value,
    ['schemaVersion', 'source', 'decisions', 'effects'],
    'plan',
    code
  );
  if (plan.schemaVersion !== 1) invalid('Unknown companion operation plan version', code);
  const source = structuralObject(
    plan.source,
    ['namespace', 'occurrenceId', 'kind'],
    'source',
    code
  );
  const decisions = mapDenseArray(plan.decisions, 'decisions', code, (entry) => {
    const decision = structuralObject(entry, ['decisionId', 'kind', 'payload'], 'decision', code);
    return {
      decisionId: nonblankString(decision.decisionId, 'decisionId', code),
      kind: nonblankString(decision.kind, 'decision kind', code),
      payload: normalizeJson(decision.payload, code),
    };
  });
  assertUnique(
    decisions.map(({ decisionId }) => decisionId),
    'decision ids',
    code
  );
  const decisionIds = new Set(decisions.map(({ decisionId }) => decisionId));
  const effects = mapDenseArray(plan.effects, 'effects', code, (entry) => {
    const effect = structuralObject(
      entry,
      ['effectId', 'kind', 'payload', 'requiresDecisionIds'],
      'effect',
      code
    );
    const requiresDecisionIds = mapDenseArray(
      effect.requiresDecisionIds,
      'decision dependencies',
      code,
      (decisionId) => nonblankString(decisionId, 'decision dependency', code)
    );
    if (requiresDecisionIds.some((decisionId) => !decisionIds.has(decisionId))) {
      invalid('Effect names an undeclared decision', code);
    }
    return {
      effectId: nonblankString(effect.effectId, 'effectId', code),
      kind: nonblankString(effect.kind, 'effect kind', code),
      payload: normalizeJson(effect.payload, code),
      requiresDecisionIds,
    };
  });
  assertUnique(
    effects.map(({ effectId }) => effectId),
    'effect ids',
    code
  );
  return {
    decisions,
    effects,
    schemaVersion: 1,
    source: {
      kind: nonblankString(source.kind, 'source kind', code),
      namespace: nonblankString(source.namespace, 'source namespace', code),
      occurrenceId: nonblankString(source.occurrenceId, 'source occurrenceId', code),
    },
  };
}

function normalizeDecisionStates(value, code) {
  return mapDenseArray(value, 'decision states', code, (entry) => {
    const slot = structuralObject(
      entry,
      ['decisionId', 'state', 'value', 'evidence'],
      'decision state',
      code
    );
    if (!DECISION_STATES.has(slot.state)) invalid('Unknown companion decision state', code);
    return {
      decisionId: nonblankString(slot.decisionId, 'decisionId', code),
      state: slot.state,
      value: normalizeJson(slot.value, code),
      evidence: normalizeJson(slot.evidence, code),
    };
  });
}

function normalizeEffectStates(value, code) {
  return mapDenseArray(value, 'effect states', code, (entry) => {
    const slot = structuralObject(
      entry,
      ['effectId', 'phase', 'evidence', 'waiver'],
      'effect state',
      code
    );
    if (!EFFECT_PHASES.has(slot.phase)) invalid('Unknown companion effect phase', code);
    return {
      effectId: nonblankString(slot.effectId, 'effectId', code),
      phase: slot.phase,
      evidence: normalizeJson(slot.evidence, code),
      waiver: slot.waiver === null ? null : normalizeStamp(slot.waiver, 'waiver', code),
    };
  });
}

function normalizeStamp(value, label, code) {
  const stamp = structuralObject(value, ['userId', 'at', 'reason'], label, code);
  return {
    userId: nonblankString(stamp.userId, `${label} userId`, code),
    at: finiteNumber(stamp.at, `${label} timestamp`, code),
    reason: nonblankString(stamp.reason, `${label} reason`, code),
  };
}

/** Each entry carries every key; one an entry's command does not use is `null`. */
function normalizeAudit(value, plan, code) {
  const known = new Set(plan.effects.map(({ effectId }) => effectId));
  return mapDenseArray(value, 'audit', code, (item) => normalizeAuditEntry(item, known, code));
}

function normalizeAuditEntry(item, known, code) {
  const entry = structuralObject(item, AUDIT_KEYS, 'audit entry', code);
  if (!AUDIT_COMMANDS.has(entry.command)) invalid('Unknown companion command', code);
  const attest = entry.command === 'attest';
  if (attest !== ATTESTED.has(entry.attested)) invalid('Unknown attested outcome', code);
  const reasoned = entry.attested === 'applied' && entry.reason !== null;
  const effectIds = auditedEffects(entry, known, code);
  return {
    commandId: normalizeOperationId(entry.commandId, code, 'commandId'),
    requestId: boundedString(entry.requestId, 'requestId', code),
    command: entry.command,
    userId: nonblankString(entry.userId, 'audit userId', code),
    at: finiteNumber(entry.at, 'audit timestamp', code),
    revision: revision(entry.revision, code),
    effectIds,
    subwriteId: attest
      ? nonblankString(entry.subwriteId, 'subwriteId', code)
      : nulled(entry, 'subwriteId', code),
    attested: attest ? entry.attested : nulled(entry, 'attested', code),
    reason: reasoned
      ? nonblankString(entry.reason, 'audit reason', code)
      : nulled(entry, 'reason', code),
    discarded:
      entry.command === 'retry'
        ? discardedItems(entry.discarded, effectIds[0], code)
        : nulled(entry, 'discarded', code),
  };
}

/** A waive names one or more effects, every other command exactly one. */
function auditedEffects({ command, effectIds }, known, code) {
  const audited = mapDenseArray(effectIds, 'audited effects', code, (effectId) => {
    if (!known.has(effectId)) invalid('An audit entry names an unknown effect', code);
    return effectId;
  });
  const counted = command === 'waive' ? audited.length > 0 : audited.length === 1;
  if (!counted) invalid('An audit entry names the wrong number of effects', code);
  return audited;
}

function discardedItems(value, effectId, code) {
  const items = mapDenseArray(value, 'discarded failures', code, (item) => {
    const keys = ['effectId', 'subwriteId', 'reason', 'attestation'];
    const discarded = structuralObject(item, keys, 'discarded failure', code);
    if (discarded.effectId !== effectId) invalid('A discarded failure names another effect', code);
    if ((discarded.attestation !== null) !== (discarded.reason === 'attestedNotApplied')) {
      invalid('Only an attested failure carries its attestation', code);
    }
    const optional = (key, label) =>
      discarded[key] === null ? null : nonblankString(discarded[key], label, code);
    return {
      effectId,
      subwriteId: optional('subwriteId', 'discarded subwriteId'),
      reason: optional('reason', 'discarded reason'),
      attestation:
        discarded.attestation === null
          ? null
          : normalizeStamp(discarded.attestation, 'attestation', code),
    };
  });
  if (items.length === 0) invalid('A retry discards at least one failure', code);
  return items;
}

function nulled(entry, key, code) {
  if (entry[key] !== null) invalid(`An audit entry for ${entry.command} carries ${key}`, code);
  return null;
}

/** Unique command ids, one waive per waived effect, capped retries and attestations, rising revisions. */
function assertAudit({ audit, revision: current, effectStates }, code) {
  assertUnique(
    audit.map(({ commandId }) => commandId),
    'audit command ids',
    code
  );
  const waives = audit.filter(({ command }) => command === 'waive');
  const waived = waives.flatMap(({ effectIds }) => effectIds);
  const phased = effectStates.filter(({ phase }) => phase === 'waived');
  if (
    phased.length !== waived.length ||
    phased.some(({ effectId }) => !waived.includes(effectId))
  ) {
    invalid('The audit must waive exactly the waived effects', code);
  }
  if (audit.length - waives.length > COMPANION_COMMAND_AUDIT_MAX) {
    invalid('The audit holds too many retries and attestations', code);
  }
  for (const [index, entry] of audit.entries()) {
    const floor = index === 0 ? 0 : audit[index - 1].revision;
    if (entry.revision <= floor || entry.revision > current) {
      invalid('Audit revisions must rise within the record revision', code);
    }
  }
}

function normalizeArchive(value, code) {
  const archive = structuralObject(value, ['hiddenAt', 'hiddenBy'], 'archive', code);
  if (archive.hiddenAt === null && archive.hiddenBy === null) {
    return { hiddenAt: null, hiddenBy: null };
  }
  if (archive.hiddenAt === null || archive.hiddenBy === null) {
    invalid('Archive metadata must be present as one pair', code);
  }
  return {
    hiddenAt: finiteNumber(archive.hiddenAt, 'archive timestamp', code),
    hiddenBy: nonblankString(archive.hiddenBy, 'archive user', code),
  };
}

function assertSlotIdentity(record, code) {
  if (record.decisionStates.length !== record.plan.decisions.length) {
    invalid('Decision slots do not match the accepted plan', code);
  }
  if (record.effectStates.length !== record.plan.effects.length) {
    invalid('Effect slots do not match the accepted plan', code);
  }
  for (const [index, decision] of record.plan.decisions.entries()) {
    if (record.decisionStates[index].decisionId !== decision.decisionId) {
      invalid('Decision slots are not in accepted-plan order', code);
    }
  }
  for (const [index, effect] of record.plan.effects.entries()) {
    if (record.effectStates[index].effectId !== effect.effectId) {
      invalid('Effect slots are not in accepted-plan order', code);
    }
  }
}

function assertSlotInvariants(record, code) {
  for (const decision of record.decisionStates) {
    const pending = decision.state === 'pending';
    if (pending !== (decision.value === null && decision.evidence === null)) {
      invalid('Decision value and evidence contradict its state', code);
    }
    if (!pending && (decision.value === null || decision.evidence === null)) {
      invalid('Resolved decisions require saved value and evidence', code);
    }
  }
  for (const effect of record.effectStates) {
    if (effect.phase === 'pending' && (effect.evidence !== null || effect.waiver !== null)) {
      invalid('Pending effects cannot carry evidence or a waiver', code);
    }
    if (
      ['applied', 'knownFailure', 'reviewRequired'].includes(effect.phase) &&
      effect.evidence === null
    ) {
      invalid('Settled or blocked effects require durable evidence', code);
    }
    if ((effect.phase === 'waived') !== (effect.waiver !== null)) {
      invalid('An effect waiver must agree with the waived phase', code);
    }
  }
  const kinds = record.plan.effects.map(({ kind }) => kind);
  assertCompanionEffectEvidence(record.effectStates, kinds, code);
  const decisions = new Map(record.decisionStates.map((slot) => [slot.decisionId, slot]));
  for (const [index, effect] of record.plan.effects.entries()) {
    const hasPendingDependency = effect.requiresDecisionIds.some(
      (decisionId) => decisions.get(decisionId)?.state === 'pending'
    );
    if (hasPendingDependency && !['pending', 'waived'].includes(record.effectStates[index].phase)) {
      invalid('An unresolved dependency cannot have an attempted effect', code);
    }
  }
}

function assertRecordState(record, code) {
  if (record.state === 'accepted') {
    assertAcceptedState(record, code);
    return;
  }
  if (record.revision === 0) invalid('A non-initial record requires a positive revision', code);
  if (record.archive.hiddenAt !== null && !TERMINAL_STATES.has(record.state)) {
    invalid('Only terminal records may be archived', code);
  }
  if (TERMINAL_STATES.has(record.state)) {
    assertTerminalState(record, code);
    return;
  }
  if (record.outcome !== null) invalid('A nonterminal record cannot carry an outcome', code);
  const expected = deriveNonterminalState(record);
  if (record.state !== expected) invalid('Record state contradicts its effect blockers', code);
}

function assertAcceptedState(record, code) {
  const allPending =
    record.revision === 0 &&
    record.acceptedAt === record.updatedAt &&
    record.outcome === null &&
    record.archive.hiddenAt === null &&
    record.archive.hiddenBy === null &&
    record.decisionStates.every(
      (slot) => slot.state === 'pending' && slot.value === null && slot.evidence === null
    ) &&
    record.effectStates.every(
      (slot) => slot.phase === 'pending' && slot.evidence === null && slot.waiver === null
    );
  if (!allPending) invalid('Accepted state must be the exact initial snapshot', code);
}

function assertTerminalState(record, code) {
  if (record.outcome === null) invalid('Terminal records require a saved outcome', code);
  const phases = record.effectStates.map(({ phase }) => phase);
  if (record.state === 'completed' && phases.some((phase) => phase !== 'applied')) {
    invalid('Completed records require every effect applied', code);
  }
  if (
    record.state === 'completedWithOmissions' &&
    (!phases.includes('waived') || phases.some((phase) => !['applied', 'waived'].includes(phase)))
  ) {
    invalid('Completed-with-omissions records require applied or waived effects', code);
  }
  const decisions = new Map(record.decisionStates.map((slot) => [slot.decisionId, slot.state]));
  for (const [index, effect] of record.plan.effects.entries()) {
    if (
      record.effectStates[index].phase === 'applied' &&
      effect.requiresDecisionIds.some((decisionId) => decisions.get(decisionId) !== 'resolved')
    ) {
      invalid('Applied effects require every declared decision', code);
    }
  }
}

/** Deeper than any update Foundry can expand: refused as unstorable before the stack runs out. */
const JSON_DEPTH_LIMIT = 64;

function normalizeJson(value, code, active = new WeakSet(), depth = 1) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') return finiteNumber(value, 'JSON number', code);
  if (typeof value !== 'object') invalid('Value is not strict JSON data', code);
  if (depth > JSON_DEPTH_LIMIT) {
    const message = 'Strict JSON data is nested too deeply';
    const error = new CompanionOperationRecordError(message, COMPANION_UNSTORABLE_KEY);
    throw Object.assign(error, { reason: 'payload-too-deep' });
  }
  if (active.has(value)) invalid('Strict JSON data cannot contain a cycle', code);
  active.add(value);
  try {
    if (Array.isArray(value)) {
      return mapDenseArray(value, 'JSON array', code, (entry) =>
        normalizeJson(entry, code, active, depth + 1)
      );
    }
    const descriptors = plainDataDescriptors(value, 'JSON object', code);
    const normalized = {};
    for (const key of Object.keys(descriptors).sort((left, right) => left.localeCompare(right))) {
      if (UNSAFE_KEYS.has(key)) invalid('Unsafe JSON object key', code);
      normalized[key] = normalizeJson(descriptors[key].value, code, active, depth + 1);
    }
    return normalized;
  } finally {
    active.delete(value);
  }
}

function mapDenseArray(value, label, code, transform) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    invalid(`${label} must be an array`, code);
  }
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(value).some((key) => typeof key === 'symbol')) {
    invalid(`${label} cannot have symbol properties`, code);
  }
  for (const [key, descriptor] of Object.entries(descriptors)) {
    if (key === 'length') continue;
    if (!/^(0|[1-9]\d*)$/u.test(key) || Number(key) >= value.length) {
      invalid(`${label} cannot have extra properties`, code);
    }
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
      invalid(`${label} cannot contain accessors or hidden values`, code);
    }
  }
  const result = [];
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.hasOwn(descriptors, String(index))) invalid(`${label} must be dense`, code);
    result.push(transform(descriptors[index].value, index));
  }
  return result;
}

function structuralObject(value, expectedKeys, label, code) {
  const descriptors = plainDataDescriptors(value, label, code);
  const compare = (left, right) => left.localeCompare(right);
  const keys = Object.keys(descriptors).sort(compare);
  const expected = [...expectedKeys].sort(compare);
  if (JSON.stringify(keys) !== JSON.stringify(expected)) {
    invalid(`${label} has missing or unknown fields`, code);
  }
  return Object.fromEntries(expectedKeys.map((key) => [key, descriptors[key].value]));
}

function plainDataDescriptors(value, label, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid(`${label} must be a plain object`, code);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    invalid(`${label} must be a plain object`, code);
  }
  if (Reflect.ownKeys(value).some((key) => typeof key === 'symbol')) {
    invalid(`${label} cannot have symbol properties`, code);
  }
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (const descriptor of Object.values(descriptors)) {
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
      invalid(`${label} cannot contain accessors or hidden values`, code);
    }
  }
  return descriptors;
}

function normalizeOperationId(value, code, label = 'operationId') {
  if (typeof value !== 'string' || !OPERATION_ID_PATTERN.test(value)) {
    invalid(`${label} must be one unmodified Foundry id`, code);
  }
  return value;
}

function nonblankString(value, label, code) {
  if (typeof value !== 'string' || !value.trim())
    invalid(`${label} must be a nonblank string`, code);
  return value;
}

function boundedString(value, label, code) {
  if (nonblankString(value, label, code).length > COMPANION_REQUEST_ID_MAX) {
    invalid(`${label} is too long`, code);
  }
  return value;
}

function finiteNumber(value, label, code) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    invalid(`${label} must be a finite number`, code);
  }
  return Object.is(value, -0) ? 0 : value;
}

function revision(value, code) {
  if (!Number.isSafeInteger(value) || value < 0) {
    invalid('revision must be a non-negative safe integer', code);
  }
  return value;
}

function assertUnique(values, label, code) {
  if (new Set(values).size !== values.length) invalid(`${label} must be unique`, code);
}

function invalid(message, code) {
  throw new CompanionOperationRecordError(message, code);
}
