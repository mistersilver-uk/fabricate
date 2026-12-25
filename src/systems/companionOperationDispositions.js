/**
 * The pure rules for a GM's companion command on an observed record: the code that refuses it,
 * and the next record an admitted one writes, before re-observation. `input` is a validated
 * command plus the sender's `userId`, the envelope's `requestId`, the timestamp `at` and, for
 * `attest`, the stored-intent `inspection` answer `{ status, receipt }` once it has been taken.
 * A `waive` may carry `unregistered`, the effect ids of consumer effects whose handler the
 * elected browser has not registered.
 */
import { nonblank } from './companionEffectSupport.js';
import {
  STALE,
  TERMINAL_STATES,
  TRANSITION,
  deriveCompanionEffectPhase,
  deriveNonterminalState,
  fail,
  hasInFlightCompanionEffect,
} from './companionOperationEvidence.js';

/** The most `retry` and `attest` entries one record's audit holds; a waive is never capped. */
export const COMPANION_COMMAND_AUDIT_MAX = 32;

const TAKE_KIND = 'pooledHoldingsConsume';
const PASSING_INSPECTIONS = new Set(['unproven', 'none']);
const PROVEN_INSPECTIONS = new Set(['landed', 'marked']);

/**
 * The first code that keeps `input` from writing, or `null`: `request-already-applied`,
 * `duplicate` or `command-id-conflict` for a known `commandId`, then `stale`, then the refusals.
 * Without `inspection` an `attest` is judged on everything but its inspection.
 */
export function companionCommandRefusal(record, input) {
  return (
    auditMatch(record, input) ??
    (input.expectedRevision === record.revision ? null : 'stale') ??
    recordRefusal(record, input) ??
    COMMANDS[input.command].refusal(record, input)
  );
}

/** The record one admitted command writes: one revision and one audit entry. */
export function nextCommandRecord(current, input) {
  const refusal = companionCommandRefusal(current, input);
  if (refusal !== null) fail(`Companion command refused: ${refusal}`, refusalCode(refusal));
  if (input.command === 'attest' && input.inspection === undefined) {
    fail('An attestation requires its inspection', TRANSITION);
  }
  if (current.revision === Number.MAX_SAFE_INTEGER) fail('Revision cannot advance', TRANSITION);
  const revision = current.revision + 1;
  const { effectStates, entry } = COMMANDS[input.command].apply(current, input);
  const audited = {
    commandId: input.commandId,
    requestId: input.requestId,
    command: input.command,
    userId: input.userId,
    at: input.at,
    revision,
    effectIds: effectIdsOf(input),
    subwriteId: null,
    attested: null,
    reason: null,
    discarded: null,
    ...entry,
  };
  const audit = [...current.audit, audited];
  const next = { ...current, revision, updatedAt: input.at, effectStates, audit };
  return { ...next, state: deriveNonterminalState(next) };
}

function refusalCode(refusal) {
  return refusal === 'stale' ? STALE : TRANSITION;
}

function auditMatch(record, input) {
  const entry = record.audit.find(({ commandId }) => commandId === input.commandId);
  if (!entry) return null;
  if (entry.requestId === input.requestId) return 'request-already-applied';
  const same =
    entry.command === input.command &&
    JSON.stringify(entry.effectIds) === JSON.stringify(effectIdsOf(input)) &&
    entry.subwriteId === (input.subwriteId ?? null) &&
    entry.attested === (input.attested ?? null);
  return same ? 'duplicate' : 'command-id-conflict';
}

function recordRefusal(record, { command }) {
  if (TERMINAL_STATES.has(record.state)) return 'terminal';
  if (command === 'waive') return null;
  if (record.state === 'awaitingDecision') return 'awaiting-decision';
  if (hasInFlightCompanionEffect(record)) return 'in-flight';
  const capped = record.audit.filter((entry) => entry.command !== 'waive').length;
  return capped >= COMPANION_COMMAND_AUDIT_MAX ? 'audit-full' : null;
}

function effectIdsOf(input) {
  return input.command === 'waive' ? [...input.effectIds] : [input.effectId];
}

function effectIndex(record, effectId) {
  return record.effectStates.findIndex((slot) => slot.effectId === effectId);
}

function stamp({ userId, at, reason }) {
  return { userId, at, reason };
}

function replaceSlot(record, index, slot) {
  return record.effectStates.map((entry, position) => (position === index ? slot : entry));
}

/** A known-failure take may rerun only once nothing it took is still outstanding. */
function takeReleased(failure) {
  return failure.detail?.rolledBack === true || failure.reason === 'attestedNotApplied';
}

function retryRefusal(record, { effectId }) {
  const index = effectIndex(record, effectId);
  if (index === -1) return 'unknown-effect';
  const slot = record.effectStates[index];
  if (slot.phase !== 'knownFailure') return 'not-known-failure';
  const held =
    record.plan.effects[index].kind === TAKE_KIND &&
    slot.evidence.subwrites.some(
      ({ phase, failure }) => phase === 'knownFailure' && !takeReleased(failure)
    );
  return held ? 'take-not-rolled-back' : null;
}

function discardedItem(effectId, subwriteId, failure) {
  const attested = failure.reason === 'attestedNotApplied';
  return {
    effectId,
    subwriteId,
    reason: nonblank(failure.reason) ? failure.reason : null,
    attestation: attested ? failure.detail.attestation : null,
  };
}

/** Null evidence when nothing applied; otherwise only the known-failure subwrites return to pending. */
function retried(record, { effectId }) {
  const index = effectIndex(record, effectId);
  const slot = record.effectStates[index];
  const { evidence } = slot;
  const failed = evidence.subwrites.filter(({ phase }) => phase === 'knownFailure');
  const discarded =
    evidence.failure === null
      ? failed.map(({ subwriteId, failure }) => discardedItem(effectId, subwriteId, failure))
      : [discardedItem(effectId, null, evidence.failure)];
  if (evidence.subwrites.every(({ phase }) => phase !== 'applied')) {
    const pending = { ...slot, phase: 'pending', evidence: null };
    return { effectStates: replaceSlot(record, index, pending), entry: { discarded } };
  }
  const subwrites = evidence.subwrites.map((subwrite) =>
    subwrite.phase === 'knownFailure'
      ? { ...subwrite, phase: 'pending', intent: null, failure: null }
      : subwrite
  );
  const next = { ...evidence, subwrites };
  const resumed = { ...slot, phase: deriveCompanionEffectPhase(next), evidence: next };
  return { effectStates: replaceSlot(record, index, resumed), entry: { discarded } };
}

function attestTarget(record, { effectId, subwriteId }) {
  const index = effectIndex(record, effectId);
  const slot = index === -1 ? null : record.effectStates[index];
  const subwrite = slot?.evidence?.subwrites.find((entry) => entry.subwriteId === subwriteId);
  return { index, slot, subwrite };
}

function attestRefusal(record, input) {
  const { index, slot, subwrite } = attestTarget(record, input);
  if (index === -1) return 'unknown-effect';
  if (!subwrite) return 'unknown-subwrite';
  if (slot.phase !== 'reviewRequired' || subwrite.phase !== 'uncertain') return 'not-uncertain';
  if (input.attested === 'applied') return null;
  if (subwrite.replays.length > 0) return 'replayed-subwrite';
  const take = record.plan.effects[index].kind === TAKE_KIND;
  if (take && subwrite.failure.detail?.rolledBack !== true) return 'take-not-rolled-back';
  return inspectionRefusal(input.inspection);
}

/** An inspection that proves the write refuses `notApplied`; one that could not judge fails closed. */
function inspectionRefusal(inspection) {
  if (inspection === undefined || PASSING_INSPECTIONS.has(inspection.status)) return null;
  return PROVEN_INSPECTIONS.has(inspection.status) ? 'proven-applied' : 'probe-unavailable';
}

function attestedSubwrite(subwrite, input) {
  const attestation = stamp(input);
  const prior = subwrite.failure;
  if (input.attested !== 'applied') {
    const failure = { reason: 'attestedNotApplied', detail: { attestation, prior } };
    return { ...subwrite, phase: 'knownFailure', failure };
  }
  const receipt =
    input.inspection.status === 'landed' ? input.inspection.receipt : { attestation, prior };
  return { ...subwrite, phase: 'applied', receipt, failure: null };
}

function attested(record, input) {
  const { index, slot, subwrite } = attestTarget(record, input);
  const settled = attestedSubwrite(subwrite, input);
  const subwrites = slot.evidence.subwrites.map((entry) =>
    entry.subwriteId === settled.subwriteId ? settled : entry
  );
  const evidence = { ...slot.evidence, subwrites };
  const next = { ...slot, phase: deriveCompanionEffectPhase(evidence), evidence };
  const proven = input.attested === 'applied' && input.inspection.status === 'landed';
  return {
    effectStates: replaceSlot(record, index, next),
    entry: {
      subwriteId: input.subwriteId,
      attested: input.attested,
      reason: proven ? input.reason : null,
    },
  };
}

/**
 * Applied, waived and in-flight effects cannot be waived, except one whose `applying` subwrite
 * waits for a handler that is gone; any other keeps its evidence as stored.
 */
function waiveRefusal(record, { effectIds, unregistered = [] }) {
  const slots = effectIds.map((effectId) => record.effectStates[effectIndex(record, effectId)]);
  if (slots.includes(undefined)) return 'unknown-effect';
  const handlerGone = (slot) => slot.evidence !== null && unregistered.includes(slot.effectId);
  const fixed = slots.some(
    (slot) =>
      slot.phase === 'applied' ||
      slot.phase === 'waived' ||
      (hasInFlightCompanionEffect({ effectStates: [slot] }) && !handlerGone(slot))
  );
  return fixed ? 'not-waivable' : null;
}

function waived(record, input) {
  const waiver = stamp(input);
  const effectStates = record.effectStates.map((slot) =>
    input.effectIds.includes(slot.effectId) ? { ...slot, phase: 'waived', waiver } : slot
  );
  return { effectStates, entry: {} };
}

const COMMANDS = Object.freeze({
  retry: { refusal: retryRefusal, apply: retried },
  attest: { refusal: attestRefusal, apply: attested },
  waive: { refusal: waiveRefusal, apply: waived },
});
