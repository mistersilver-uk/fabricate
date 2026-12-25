/**
 * The status view of one stored companion operation: a detached copy with a fixed key set. It
 * carries no stored outcome, request id or intent, lifts each GM attestation out of the evidence
 * it is stored in, and unwraps each handler receipt.
 */
import { isPlainObject } from '../utils/scalars.js';

import {
  CONSUMER_EFFECT_KIND,
  consumerEffectRegistry,
  unregisteredConsumerEffects,
} from './companionConsumerEffects.js';

const copy = (value) => structuredClone(value ?? null);

const failureView = (failure) =>
  failure ? { reason: failure.reason ?? null, detail: copy(failure.detail) } : null;

/** The attested evidence a subwrite stores, `{ attestation, prior }`, or `null`. */
function attestedOf({ receipt, failure }) {
  if (isPlainObject(receipt) && Object.hasOwn(receipt, 'attestation')) return receipt;
  return failure?.reason === 'attestedNotApplied' ? failure.detail : null;
}

/** A consumer subwrite's receipt is stored as `{ handlerReceipt }`; the view shows the handler's. */
function receiptView(receipt, kind) {
  const wrapped = kind === CONSUMER_EFFECT_KIND && isPlainObject(receipt);
  return copy(wrapped ? receipt.handlerReceipt : receipt);
}

function subwriteView(subwrite, kind) {
  const { subwriteId, phase, target, receipt, failure, replays } = subwrite;
  const attested = attestedOf(subwrite);
  const stamp = attested?.attestation;
  return {
    subwriteId,
    phase,
    target: copy(target),
    receipt: attested === receipt ? null : receiptView(receipt, kind),
    failure: attested && failure ? { reason: failure.reason, detail: null } : failureView(failure),
    attestation: stamp
      ? { userId: stamp.userId, at: stamp.at, reason: stamp.reason, prior: copy(attested.prior) }
      : null,
    replays: replays.map((replay) => ({ at: replay.at, failure: failureView(replay.failure) })),
  };
}

function effectView({ effectId, phase, evidence, waiver }, kind, unregistered) {
  const unfinished = phase === 'pending' || phase === 'applying';
  return {
    effectId,
    kind,
    phase,
    failure: failureView(evidence?.failure),
    waiver: copy(waiver),
    awaitingHandler: unfinished && unregistered.includes(effectId),
    subwrites: (evidence?.subwrites ?? []).map((subwrite) => subwriteView(subwrite, kind)),
  };
}

function auditView({ commandId, command, userId, at, revision, effectIds, ...rest }) {
  const { subwriteId, attested, reason, discarded } = rest;
  const stamped = { commandId, command, userId, at, revision, effectIds: [...effectIds] };
  return { ...stamped, subwriteId, attested, reason, discarded: copy(discarded) };
}

/** Each `{ effectId, subwriteId }` whose subwrite view passes `test`. */
function subwritesWhere(effects, test) {
  return effects.flatMap(({ effectId, subwrites }) =>
    subwrites.filter(test).map(({ subwriteId }) => ({ effectId, subwriteId }))
  );
}

/**
 * The view of `record`, a record as the record module observes it. `recovery` is
 * `{ retained, refusedRelease }` as the recovery pass's `status` answers it, naming operation ids;
 * the view keeps only what names this operation. `registry` holds this page's consumer handlers.
 */
export function companionOperationView(record, recovery = {}, registry = consumerEffectRegistry) {
  const { operationId, plan } = record;
  const unregistered = unregisteredConsumerEffects(record, registry);
  const effects = record.effectStates.map((slot, index) =>
    effectView(slot, plan.effects[index].kind, unregistered)
  );
  const refused = recovery.refusedRelease;
  return {
    operationId,
    revision: record.revision,
    state: record.state,
    acceptedAt: record.acceptedAt,
    updatedAt: record.updatedAt,
    source: copy(plan.source),
    archived: record.archive.hiddenAt !== null,
    decisions: record.decisionStates.map(({ decisionId, state }) => ({ decisionId, state })),
    effects,
    audit: record.audit.map(auditView),
    unproven: subwritesWhere(effects, ({ failure }) => failure?.reason === 'recoveryUnproven'),
    replayed: subwritesWhere(effects, ({ replays }) => replays.length > 0),
    recovery: {
      retained: recovery.retained === operationId,
      refusedRelease: refused?.operationId === operationId ? { reason: refused.reason } : null,
    },
  };
}
